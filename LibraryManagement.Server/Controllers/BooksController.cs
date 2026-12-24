using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using LibraryManagement.Core.Security;
using LibraryManagement.Service.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LibraryManagement.Server.Controllers;

[ApiController]
[Route("api/books")]
public class BooksController(IBookService bookService, IHttpClientFactory httpClientFactory) : ControllerBase
{
    [Authorize(Policy = Permissions.BooksView)]
    [HttpGet]
    public async Task<IActionResult> Search(
        [FromQuery] string? search,
        [FromQuery] string? category,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        var result = await bookService.SearchAsync(search, category, page, pageSize, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

    [Authorize(Policy = Permissions.BooksView)]
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetById(Guid id, CancellationToken ct)
    {
        var result = await bookService.GetByIdAsync(id, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

    [Authorize(Policy = Permissions.BooksView)]
    [HttpGet("{id:guid}/copies")]
    public async Task<IActionResult> GetCopies(Guid id, CancellationToken ct)
    {
        var result = await bookService.GetCopiesAsync(id, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

    [Authorize(Policy = Permissions.BooksView)]
    [HttpGet("{id:guid}/cover")]
    public async Task<IActionResult> GetCover(Guid id, CancellationToken ct)
    {
        var result = await bookService.GetCoverFileAsync(id, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.Error });
        }

        return PhysicalFile(result.Data.FullPath, result.Data.ContentType);
    }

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

    [Authorize(Policy = Permissions.BooksManage)]
    [HttpGet("isbn/{isbn}")]
    public async Task<IActionResult> LookupIsbn(string isbn, CancellationToken ct)
    {
        var cleaned = NormalizeIsbnInput(isbn);
        if (cleaned.Length is not (10 or 13))
        {
            return BadRequest(new { error = "ISBN must contain 10 or 13 digits." });
        }

        var candidates = BuildIsbnCandidates(cleaned);
        var client = httpClientFactory.CreateClient("IsbnLookup");

        // 1. Open Library Books API (ISBN-13 + ISBN-10 batch)
        var olResult = await TryLookupOpenLibraryAsync(client, candidates, cleaned, ct);
        if (olResult is not null) return Ok(olResult);

        // 2. Open Library Search API (catches editions not in jscmd=data)
        var olSearchResult = await TryLookupOpenLibrarySearchAsync(client, candidates, cleaned, ct);
        if (olSearchResult is not null) return Ok(olSearchResult);

        // 3. Google Books API
        var gbResult = await TryLookupGoogleBooksAsync(client, candidates, cleaned, ct);
        if (gbResult is not null) return Ok(gbResult);

        // 4. Goodreads schema.org JSON-LD (catches Indian/regional/trade editions like 978-8172345136 / 8172345135)
        var grResult = await TryLookupGoodreadsAsync(client, candidates, cleaned, ct);
        if (grResult is not null) return Ok(grResult);

        // 5. Crossref REST API (catches academic, textbook, and publisher-DOI ISBNs)
        var crResult = await TryLookupCrossrefAsync(client, candidates, cleaned, ct);
        if (crResult is not null) return Ok(crResult);

        // 6. Amazon Books catalog search (catches brand-new releases & regional printings like 978-0143474951)
        var amzResult = await TryLookupAmazonBooksAsync(client, candidates, cleaned, ct);
        if (amzResult is not null) return Ok(amzResult);

        return NotFound(new { error = $"No book found for ISBN {cleaned}." });
    }

    [Authorize(Policy = Permissions.BooksManage)]
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateBookRequest request, CancellationToken ct)
    {
        var result = await bookService.CreateAsync(request, ct);
        if (!result.Succeeded)
        {
            return StatusCode(result.StatusCode, new { error = result.Error });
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

        return CreatedAtAction(nameof(GetById), new { id = bookData.Id }, bookData);
    }

    [Authorize(Policy = Permissions.BooksManage)]
    [HttpPut("{id:guid}")]
    public async Task<IActionResult> Update(Guid id, [FromBody] UpdateBookRequest request, CancellationToken ct)
    {
        var result = await bookService.UpdateAsync(id, request, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

    [Authorize(Policy = Permissions.BooksManage)]
    [HttpPost("{id:guid}/copies")]
    public async Task<IActionResult> AddCopy(Guid id, [FromBody] AddCopyRequest request, CancellationToken ct)
    {
        var result = await bookService.AddCopyAsync(id, request, ct);
        return result.Succeeded
            ? StatusCode(result.StatusCode, result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

    [Authorize(Policy = Permissions.BooksManage)]
    [HttpPatch("copies/{copyId:guid}/status")]
    public async Task<IActionResult> UpdateCopyStatus(Guid copyId, [FromBody] UpdateCopyStatusRequest request, CancellationToken ct)
    {
        var result = await bookService.UpdateCopyStatusAsync(copyId, request, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

    [Authorize(Policy = Permissions.BooksManage)]
    [HttpPut("{id:guid}/cover")]
    public async Task<IActionResult> UploadCover(Guid id, IFormFile? file, CancellationToken ct)
    {
        if (file is null)
        {
            return BadRequest(new { error = "No file uploaded." });
        }

        await using var stream = file.OpenReadStream();
        var result = await bookService.UploadCoverAsync(id, stream, file.ContentType, file.Length, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

    [Authorize(Policy = Permissions.BooksManage)]
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var result = await bookService.DeleteAsync(id, ct);
        return result.Succeeded
            ? NoContent()
            : StatusCode(result.StatusCode, new { error = result.Error });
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
            var client = httpClientFactory.CreateClient("IsbnLookup");

            using var resp = await client.GetAsync(uri, HttpCompletionOption.ResponseHeadersRead, ct);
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

    private static async Task<object?> TryLookupOpenLibraryAsync(
        HttpClient client,
        IReadOnlyList<string> candidates,
        string primaryIsbn,
        CancellationToken ct)
    {
        try
        {
            var bibkeys = string.Join(",", candidates.Select(c => $"ISBN:{c}"));
            var url = $"https://openlibrary.org/api/books?bibkeys={bibkeys}&format=json&jscmd=data";
            using var resp = await client.GetAsync(url, ct);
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

            return new
            {
                isbn = primaryIsbn,
                title,
                author,
                publisher,
                publicationYear = year,
                description = "",
                coverUrl = UpgradeToHttps(coverUrl),
                source = "Open Library"
            };
        }
        catch
        {
            return null;
        }
    }

    private static async Task<object?> TryLookupOpenLibrarySearchAsync(
        HttpClient client,
        IReadOnlyList<string> candidates,
        string primaryIsbn,
        CancellationToken ct)
    {
        foreach (var candidate in candidates)
        {
            try
            {
                var url = $"https://openlibrary.org/search.json?isbn={candidate}&limit=1";
                using var resp = await client.GetAsync(url, ct);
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

                return new
                {
                    isbn = primaryIsbn,
                    title,
                    author,
                    publisher,
                    publicationYear = year,
                    description = "",
                    coverUrl,
                    source = "Open Library"
                };
            }
            catch
            {
                // Continue to next candidate
            }
        }
        return null;
    }

    private static async Task<object?> TryLookupGoogleBooksAsync(
        HttpClient client,
        IReadOnlyList<string> candidates,
        string primaryIsbn,
        CancellationToken ct)
    {
        foreach (var candidate in candidates)
        {
            try
            {
                var url = $"https://www.googleapis.com/books/v1/volumes?q=isbn:{candidate}";
                using var resp = await client.GetAsync(url, ct);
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

                return new
                {
                    isbn = primaryIsbn,
                    title,
                    author,
                    publisher,
                    publicationYear = year,
                    description,
                    coverUrl = UpgradeToHttps(coverUrl),
                    source = "Google Books"
                };
            }
            catch
            {
                // Try next candidate or fallback provider
            }
        }
        return null;
    }

    private static async Task<object?> TryLookupGoodreadsAsync(
        HttpClient client,
        IReadOnlyList<string> candidates,
        string primaryIsbn,
        CancellationToken ct)
    {
        foreach (var candidate in candidates)
        {
            try
            {
                var url = $"https://www.goodreads.com/book/isbn/{candidate}";
                using var resp = await client.GetAsync(url, ct);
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

                return new
                {
                    isbn = primaryIsbn,
                    title,
                    author,
                    publisher = "",
                    publicationYear = DateTime.UtcNow.Year,
                    description = "",
                    coverUrl = UpgradeToHttps(coverUrl),
                    source = "Goodreads"
                };
            }
            catch
            {
                // Try next candidate
            }
        }
        return null;
    }

    private static async Task<object?> TryLookupCrossrefAsync(
        HttpClient client,
        IReadOnlyList<string> candidates,
        string primaryIsbn,
        CancellationToken ct)
    {
        foreach (var candidate in candidates)
        {
            try
            {
                var url = $"https://api.crossref.org/works?filter=isbn:{candidate}&rows=1";
                using var resp = await client.GetAsync(url, ct);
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

                return new
                {
                    isbn = primaryIsbn,
                    title,
                    author,
                    publisher,
                    publicationYear = year,
                    description = "",
                    coverUrl = (string?)null,
                    source = "Crossref"
                };
            }
            catch
            {
                // Try next candidate
            }
        }
        return null;
    }

    private static async Task<object?> TryLookupAmazonBooksAsync(
        HttpClient client,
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
                    using var resp = await client.GetAsync(url, ct);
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
                        // Upgrade thumbnail modifier (e.g. ._AC_UY218_.) to crisp 500px cover
                        coverUrl = Regex.Replace(imgMatch.Groups[1].Value, @"\._[A-Z0-9_,]+_\.", "._SL500_.");
                    }

                    return new
                    {
                        isbn = primaryIsbn,
                        title = cleanTitle,
                        author,
                        publisher = "",
                        publicationYear = year,
                        description = rawTitle != cleanTitle ? rawTitle : "",
                        coverUrl,
                        source = "Amazon Books"
                    };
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
