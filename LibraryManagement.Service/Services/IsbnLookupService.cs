using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using LibraryManagement.Service.Interfaces;

namespace LibraryManagement.Service.Services;

public class IsbnLookupService(HttpClient httpClient, IBookService bookService) : IIsbnLookupService
{
    private static readonly HashSet<string> AllowedCoverHosts = new(StringComparer.OrdinalIgnoreCase)
    {
        "covers.openlibrary.org",
        "books.google.com",
        "books.googleusercontent.com",
        "m.media-amazon.com",
        "images-na.ssl-images-amazon.com",
        "i.gr-assets.com",
        "compressed.photo.goodreads.com"
    };

    public async Task<ServiceResult<IsbnLookupResult>> LookupByIsbnAsync(string isbn, CancellationToken ct = default)
    {
        var cleaned = NormalizeIsbnInput(isbn);
        if (cleaned.Length is not (10 or 13))
        {
            return ServiceResult<IsbnLookupResult>.Fail("ISBN must contain 10 or 13 digits.", 400);
        }

        var candidates = BuildIsbnCandidates(cleaned);

        var olResult = await TryLookupOpenLibraryAsync(candidates, cleaned, ct);
        if (olResult is not null) return ServiceResult<IsbnLookupResult>.Ok(olResult);

        var olSearchResult = await TryLookupOpenLibrarySearchAsync(candidates, cleaned, ct);
        if (olSearchResult is not null) return ServiceResult<IsbnLookupResult>.Ok(olSearchResult);

        var gbResult = await TryLookupGoogleBooksAsync(candidates, cleaned, ct);
        if (gbResult is not null) return ServiceResult<IsbnLookupResult>.Ok(gbResult);

        var grResult = await TryLookupGoodreadsAsync(candidates, cleaned, ct);
        if (grResult is not null) return ServiceResult<IsbnLookupResult>.Ok(grResult);

        var crResult = await TryLookupCrossrefAsync(candidates, cleaned, ct);
        if (crResult is not null) return ServiceResult<IsbnLookupResult>.Ok(crResult);

        var amzResult = await TryLookupAmazonBooksAsync(candidates, cleaned, ct);
        if (amzResult is not null) return ServiceResult<IsbnLookupResult>.Ok(amzResult);

        return ServiceResult<IsbnLookupResult>.Fail($"No book found for ISBN {cleaned}.", 404);
    }

    public async Task<ServiceResult<BookResponse>> CreateBookWithCoverAsync(CreateBookRequest request, CancellationToken ct = default)
    {
        var result = await bookService.CreateAsync(request, ct);
        if (!result.Succeeded)
        {
            return result;
        }

        var bookData = result.Data!;
        if (!string.IsNullOrWhiteSpace(request.CoverUrl))
        {
            var updatedWithCover = await TryDownloadAndAttachCoverAsync(bookData.Id, request.CoverUrl, ct);
            if (updatedWithCover is not null)
            {
                bookData = updatedWithCover;
            }
        }

        return ServiceResult<BookResponse>.Ok(bookData, 201);
    }

    private async Task<BookResponse?> TryDownloadAndAttachCoverAsync(Guid bookId, string coverUrl, CancellationToken ct)
    {
        if (!Uri.TryCreate(coverUrl.Trim(), UriKind.Absolute, out var uri) ||
            !string.Equals(uri.Scheme, Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase) ||
            !AllowedCoverHosts.Contains(uri.Host))
        {
            return null;
        }

        try
        {
            using var resp = await httpClient.GetAsync(uri, HttpCompletionOption.ResponseHeadersRead, ct);
            if (!resp.IsSuccessStatusCode) return null;

            var mediaType = resp.Content.Headers.ContentType?.MediaType ?? "";
            if (string.IsNullOrEmpty(mediaType))
            {
                mediaType = uri.AbsolutePath.EndsWith(".png", StringComparison.OrdinalIgnoreCase)
                    ? "image/png"
                    : "image/jpeg";
            }

            var bytes = await resp.Content.ReadAsByteArrayAsync(ct);
            if (bytes.Length is <= 0 or > 2 * 1024 * 1024) return null;

            await using var ms = new MemoryStream(bytes);
            var uploadRes = await bookService.UploadCoverAsync(bookId, ms, mediaType, bytes.Length, ct);
            return uploadRes.Succeeded ? uploadRes.Data : null;
        }
        catch
        {
            return null;
        }
    }

    private async Task<IsbnLookupResult?> TryLookupOpenLibraryAsync(
        IReadOnlyList<string> candidates,
        string primaryIsbn,
        CancellationToken ct)
    {
        try
        {
            var bibkeys = string.Join(",", candidates.Select(c => $"ISBN:{c}"));
            var url = $"https://openlibrary.org/api/books?bibkeys={bibkeys}&format=json&jscmd=data";
            using var resp = await httpClient.GetAsync(url, ct);
            if (!resp.IsSuccessStatusCode) return null;

            await using var stream = await resp.Content.ReadAsStreamAsync(ct);
            using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct);

            JsonElement bookEl = default;
            var found = false;
            foreach (var c in candidates)
            {
                if (doc.RootElement.TryGetProperty($"ISBN:{c}", out bookEl))
                {
                    found = true;
                    break;
                }
            }
            if (!found) return null;

            var title = bookEl.TryGetProperty("title", out var t) ? t.GetString() ?? "" : "";
            if (string.IsNullOrWhiteSpace(title)) return null;

            var author = "";
            if (bookEl.TryGetProperty("authors", out var authors) && authors.ValueKind == JsonValueKind.Array && authors.GetArrayLength() > 0)
            {
                author = authors[0].TryGetProperty("name", out var aName) ? aName.GetString() ?? "" : "";
            }

            var publisher = "";
            if (bookEl.TryGetProperty("publishers", out var pubs) && pubs.ValueKind == JsonValueKind.Array && pubs.GetArrayLength() > 0)
            {
                publisher = pubs[0].TryGetProperty("name", out var pName) ? pName.GetString() ?? "" : "";
            }

            var year = ParseYearOrCurrent(bookEl.TryGetProperty("publish_date", out var pd) ? pd.GetString() : null);

            string? coverUrl = null;
            if (bookEl.TryGetProperty("cover", out var coverEl) && coverEl.ValueKind == JsonValueKind.Object)
            {
                coverUrl = (coverEl.TryGetProperty("large", out var lg) ? lg.GetString() : null)
                        ?? (coverEl.TryGetProperty("medium", out var md) ? md.GetString() : null);
            }
            coverUrl ??= $"https://covers.openlibrary.org/b/isbn/{primaryIsbn}-L.jpg?default=false";

            return new IsbnLookupResult(
                primaryIsbn,
                title,
                author,
                publisher,
                year,
                "",
                UpgradeToHttps(coverUrl),
                "Open Library");
        }
        catch
        {
            return null;
        }
    }

    private async Task<IsbnLookupResult?> TryLookupOpenLibrarySearchAsync(
        IReadOnlyList<string> candidates,
        string primaryIsbn,
        CancellationToken ct)
    {
        foreach (var candidate in candidates)
        {
            try
            {
                var url = $"https://openlibrary.org/search.json?isbn={candidate}&limit=1";
                using var resp = await httpClient.GetAsync(url, ct);
                if (!resp.IsSuccessStatusCode) continue;

                await using var stream = await resp.Content.ReadAsStreamAsync(ct);
                using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct);
                if (!doc.RootElement.TryGetProperty("docs", out var docs) ||
                    docs.ValueKind != JsonValueKind.Array ||
                    docs.GetArrayLength() == 0)
                {
                    continue;
                }

                var d = docs[0];
                var title = d.TryGetProperty("title", out var t) ? t.GetString() ?? "" : "";
                if (string.IsNullOrWhiteSpace(title)) continue;

                var author = "";
                if (d.TryGetProperty("author_name", out var authors) && authors.ValueKind == JsonValueKind.Array && authors.GetArrayLength() > 0)
                {
                    author = authors[0].GetString() ?? "";
                }

                var publisher = "";
                if (d.TryGetProperty("publisher", out var pubs) && pubs.ValueKind == JsonValueKind.Array && pubs.GetArrayLength() > 0)
                {
                    publisher = pubs[0].GetString() ?? "";
                }

                var year = DateTime.UtcNow.Year;
                if (d.TryGetProperty("first_publish_year", out var fpy) && fpy.TryGetInt32(out var parsedYear))
                {
                    year = parsedYear;
                }

                string? coverUrl = null;
                if (d.TryGetProperty("cover_i", out var coverId) && coverId.TryGetInt64(out var cid))
                {
                    coverUrl = $"https://covers.openlibrary.org/b/id/{cid}-L.jpg";
                }

                return new IsbnLookupResult(
                    primaryIsbn,
                    title,
                    author,
                    publisher,
                    year,
                    "",
                    coverUrl,
                    "Open Library");
            }
            catch
            {
                // Continue to next candidate
            }
        }
        return null;
    }

    private async Task<IsbnLookupResult?> TryLookupGoogleBooksAsync(
        IReadOnlyList<string> candidates,
        string primaryIsbn,
        CancellationToken ct)
    {
        foreach (var candidate in candidates)
        {
            try
            {
                var url = $"https://www.googleapis.com/books/v1/volumes?q=isbn:{candidate}";
                using var resp = await httpClient.GetAsync(url, ct);
                if (!resp.IsSuccessStatusCode) continue;

                await using var stream = await resp.Content.ReadAsStreamAsync(ct);
                using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct);
                if (!doc.RootElement.TryGetProperty("items", out var items) ||
                    items.ValueKind != JsonValueKind.Array ||
                    items.GetArrayLength() == 0)
                {
                    continue;
                }

                if (!items[0].TryGetProperty("volumeInfo", out var info)) continue;

                var title = info.TryGetProperty("title", out var t) ? t.GetString() ?? "" : "";
                if (string.IsNullOrWhiteSpace(title)) continue;

                var author = "";
                if (info.TryGetProperty("authors", out var authors) && authors.ValueKind == JsonValueKind.Array && authors.GetArrayLength() > 0)
                {
                    author = authors[0].GetString() ?? "";
                }

                var publisher = info.TryGetProperty("publisher", out var pub) ? pub.GetString() ?? "" : "";
                var year = ParseYearOrCurrent(info.TryGetProperty("publishedDate", out var pd) ? pd.GetString() : null);
                var description = info.TryGetProperty("description", out var desc) ? desc.GetString() ?? "" : "";

                string? coverUrl = null;
                if (info.TryGetProperty("imageLinks", out var imgLinks) && imgLinks.ValueKind == JsonValueKind.Object)
                {
                    coverUrl = (imgLinks.TryGetProperty("thumbnail", out var th) ? th.GetString() : null)
                            ?? (imgLinks.TryGetProperty("smallThumbnail", out var sth) ? sth.GetString() : null);
                }

                return new IsbnLookupResult(
                    primaryIsbn,
                    title,
                    author,
                    publisher,
                    year,
                    description,
                    UpgradeToHttps(coverUrl),
                    "Google Books");
            }
            catch
            {
                // Try next candidate or fallback provider
            }
        }
        return null;
    }

    private async Task<IsbnLookupResult?> TryLookupGoodreadsAsync(
        IReadOnlyList<string> candidates,
        string primaryIsbn,
        CancellationToken ct)
    {
        foreach (var candidate in candidates)
        {
            try
            {
                var url = $"https://www.goodreads.com/book/isbn/{candidate}";
                using var resp = await httpClient.GetAsync(url, ct);
                if (!resp.IsSuccessStatusCode) continue;

                var html = await resp.Content.ReadAsStringAsync(ct);
                var ldMatch = Regex.Match(html, @"<script\s+type=""application/ld\+json"">\s*(\{.*?\})\s*</script>", RegexOptions.Singleline);
                if (!ldMatch.Success) continue;

                using var doc = JsonDocument.Parse(ldMatch.Groups[1].Value);
                var root = doc.RootElement;
                var title = root.TryGetProperty("name", out var n) ? WebUtility.HtmlDecode(n.GetString() ?? "") : "";
                if (string.IsNullOrWhiteSpace(title)) continue;

                var author = "";
                if (root.TryGetProperty("author", out var authors) && authors.ValueKind == JsonValueKind.Array && authors.GetArrayLength() > 0)
                {
                    var rawAuthor = authors[0].TryGetProperty("name", out var aName) ? aName.GetString() ?? "" : "";
                    author = WebUtility.HtmlDecode(Regex.Replace(rawAuthor, @"\s+", " ").Trim());
                }

                var coverUrl = root.TryGetProperty("image", out var img) ? img.GetString() : null;

                return new IsbnLookupResult(
                    primaryIsbn,
                    title,
                    author,
                    "",
                    DateTime.UtcNow.Year,
                    "",
                    UpgradeToHttps(coverUrl),
                    "Goodreads");
            }
            catch
            {
                // Try next candidate
            }
        }
        return null;
    }

    private async Task<IsbnLookupResult?> TryLookupCrossrefAsync(
        IReadOnlyList<string> candidates,
        string primaryIsbn,
        CancellationToken ct)
    {
        foreach (var candidate in candidates)
        {
            try
            {
                var url = $"https://api.crossref.org/works?filter=isbn:{candidate}&rows=1";
                using var resp = await httpClient.GetAsync(url, ct);
                if (!resp.IsSuccessStatusCode) continue;

                await using var stream = await resp.Content.ReadAsStreamAsync(ct);
                using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct);
                if (!doc.RootElement.TryGetProperty("message", out var msg) ||
                    !msg.TryGetProperty("items", out var items) ||
                    items.ValueKind != JsonValueKind.Array ||
                    items.GetArrayLength() == 0)
                {
                    continue;
                }

                var item = items[0];
                var title = "";
                if (item.TryGetProperty("title", out var titles) && titles.ValueKind == JsonValueKind.Array && titles.GetArrayLength() > 0)
                {
                    title = titles[0].GetString() ?? "";
                }
                if (string.IsNullOrWhiteSpace(title)) continue;

                var author = "";
                if (item.TryGetProperty("author", out var authors) && authors.ValueKind == JsonValueKind.Array && authors.GetArrayLength() > 0)
                {
                    var a0 = authors[0];
                    var given = a0.TryGetProperty("given", out var g) ? g.GetString() ?? "" : "";
                    var family = a0.TryGetProperty("family", out var f) ? f.GetString() ?? "" : "";
                    author = $"{given} {family}".Trim();
                }

                var publisher = item.TryGetProperty("publisher", out var pub) ? pub.GetString() ?? "" : "";
                var year = DateTime.UtcNow.Year;
                if (item.TryGetProperty("issued", out var issued) &&
                    issued.TryGetProperty("date-parts", out var dp) &&
                    dp.ValueKind == JsonValueKind.Array &&
                    dp.GetArrayLength() > 0 &&
                    dp[0].ValueKind == JsonValueKind.Array &&
                    dp[0].GetArrayLength() > 0 &&
                    dp[0][0].TryGetInt32(out var issuedYear))
                {
                    year = issuedYear;
                }

                return new IsbnLookupResult(
                    primaryIsbn,
                    title,
                    author,
                    publisher,
                    year,
                    "",
                    null,
                    "Crossref");
            }
            catch
            {
                // Try next candidate
            }
        }
        return null;
    }

    private async Task<IsbnLookupResult?> TryLookupAmazonBooksAsync(
        IReadOnlyList<string> candidates,
        string primaryIsbn,
        CancellationToken ct)
    {
        string[] domains = ["www.amazon.in", "www.amazon.com"];
        foreach (var domain in domains)
        {
            foreach (var candidate in candidates)
            {
                try
                {
                    var url = $"https://{domain}/s?k={candidate}&i=stripbooks";
                    using var resp = await httpClient.GetAsync(url, ct);
                    if (!resp.IsSuccessStatusCode) continue;

                    var html = await resp.Content.ReadAsStringAsync(ct);
                    if (html.Contains("No results for", StringComparison.OrdinalIgnoreCase)) continue;

                    var markerIdx = html.IndexOf("data-component-type=\"s-search-result\"", StringComparison.OrdinalIgnoreCase);
                    if (markerIdx < 0) continue;

                    var sliceLen = Math.Min(8000, html.Length - markerIdx);
                    var card = html.Substring(markerIdx, sliceLen);

                    var h2Match = Regex.Match(card, @"<h2[^>]*>(.*?)</h2>", RegexOptions.Singleline | RegexOptions.IgnoreCase);
                    if (!h2Match.Success) continue;

                    var rawTitle = WebUtility.HtmlDecode(Regex.Replace(h2Match.Groups[1].Value, "<[^>]+>", " "));
                    rawTitle = Regex.Replace(rawTitle, @"\s+", " ").Trim();
                    if (string.IsNullOrWhiteSpace(rawTitle)) continue;

                    var cleanTitle = rawTitle.Contains(" | ")
                        ? rawTitle.Split(" | ", 2, StringSplitOptions.TrimEntries)[0]
                        : rawTitle;

                    var author = "";
                    var year = DateTime.UtcNow.Year;
                    var byRowMatch = Regex.Match(
                        card,
                        @"<div\s+class=""a-row[^""]*a-size-base\s+a-color-secondary""[^>]*>(.*?)</div>",
                        RegexOptions.Singleline | RegexOptions.IgnoreCase);
                    if (byRowMatch.Success)
                    {
                        var byText = WebUtility.HtmlDecode(Regex.Replace(byRowMatch.Groups[1].Value, "<[^>]+>", " "));
                        byText = Regex.Replace(byText, @"\s+", " ").Trim();
                        year = ParseYearOrCurrent(byText);

                        var byParts = byText.Split('|', StringSplitOptions.TrimEntries);
                        var authorPart = byParts.FirstOrDefault(p => p.StartsWith("by ", StringComparison.OrdinalIgnoreCase));
                        if (authorPart is not null)
                        {
                            author = authorPart[3..].Trim();
                            var andIdx = author.IndexOf(" and ", StringComparison.OrdinalIgnoreCase);
                            if (andIdx > 0) author = author[..andIdx].Trim();
                            var commaIdx = author.IndexOf(',');
                            if (commaIdx > 0) author = author[..commaIdx].Trim();
                        }
                    }

                    string? coverUrl = null;
                    var imgMatch = Regex.Match(card, @"src=""(https://m\.media-amazon\.com/images/I/[^""]+)""", RegexOptions.IgnoreCase);
                    if (imgMatch.Success)
                    {
                        coverUrl = Regex.Replace(imgMatch.Groups[1].Value, @"\._[A-Z0-9_,]+_\.", "._SL500_.");
                    }

                    return new IsbnLookupResult(
                        primaryIsbn,
                        cleanTitle,
                        author,
                        "",
                        year,
                        rawTitle != cleanTitle ? rawTitle : "",
                        coverUrl,
                        "Amazon Books");
                }
                catch
                {
                    // Try next candidate or domain
                }
            }
        }
        return null;
    }

    private static string NormalizeIsbnInput(string isbn)
    {
        var chars = isbn.Where(c => char.IsDigit(c) || c is 'X' or 'x').Select(char.ToUpperInvariant).ToArray();
        return new string(chars);
    }

    private static IReadOnlyList<string> BuildIsbnCandidates(string cleaned)
    {
        var list = new List<string> { cleaned };
        if (cleaned.Length == 13 && cleaned.StartsWith("978") && cleaned.All(char.IsDigit))
        {
            var core9 = cleaned.Substring(3, 9);
            var sum = 0;
            for (var i = 0; i < 9; i++)
            {
                sum += (10 - i) * (core9[i] - '0');
            }
            var rem = (11 - (sum % 11)) % 11;
            var check = rem == 10 ? "X" : rem.ToString();
            list.Add(core9 + check);
        }
        else if (cleaned.Length == 10 && cleaned[..9].All(char.IsDigit))
        {
            var core12 = "978" + cleaned[..9];
            var sum = 0;
            for (var i = 0; i < 12; i++)
            {
                sum += (core12[i] - '0') * (i % 2 == 0 ? 1 : 3);
            }
            var check = (10 - (sum % 10)) % 10;
            list.Add(core12 + check);
        }
        return list;
    }

    private static int ParseYearOrCurrent(string? raw)
    {
        if (!string.IsNullOrWhiteSpace(raw))
        {
            var match = Regex.Match(raw, @"\b(1[4-9]\d{2}|20\d{2})\b");
            if (match.Success && int.TryParse(match.Value, out var year))
            {
                return year;
            }
        }
        return DateTime.UtcNow.Year;
    }

    private static string? UpgradeToHttps(string? url)
    {
        if (string.IsNullOrWhiteSpace(url)) return null;
        return url.StartsWith("http://", StringComparison.OrdinalIgnoreCase)
            ? "https://" + url.Substring(7)
            : url;
    }
}
