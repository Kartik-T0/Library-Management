using System.Text.Json;
using LibrarayManagment.Core.Security;
using LibrarayManagment.Service.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LibraryManagment.Server.Controllers;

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

    [Authorize(Policy = Permissions.BooksManage)]
    [HttpGet("isbn/{isbn}")]
    public async Task<IActionResult> LookupIsbn(string isbn, CancellationToken ct)
    {
        var digits = new string(isbn.Where(char.IsDigit).ToArray());
        if (digits.Length is not (10 or 13))
        {
            return BadRequest(new { error = "ISBN must contain 10 or 13 digits." });
        }

        var client = httpClientFactory.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(8);
        var url = $"https://openlibrary.org/api/books?bibkeys=ISBN:{digits}&format=json&jscmd=data";

        try
        {
            using var resp = await client.GetAsync(url, ct);
            if (!resp.IsSuccessStatusCode)
            {
                return StatusCode(502, new { error = "ISBN lookup service unavailable." });
            }

            await using var stream = await resp.Content.ReadAsStreamAsync(ct);
            using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct);
            if (!doc.RootElement.TryGetProperty($"ISBN:{digits}", out var bookEl))
            {
                return NotFound(new { error = $"No book found for ISBN {digits}." });
            }

            var title = bookEl.TryGetProperty("title", out var t) ? t.GetString() ?? "" : "";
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

            var year = DateTime.UtcNow.Year;
            if (bookEl.TryGetProperty("publish_date", out var pd))
            {
                var pdStr = pd.GetString() ?? "";
                var yearDigits = System.Text.RegularExpressions.Regex.Match(pdStr, @"\b(1[4-9]\d{2}|20\d{2})\b");
                if (yearDigits.Success && int.TryParse(yearDigits.Value, out var parsedYear))
                {
                    year = parsedYear;
                }
            }

            return Ok(new { isbn = digits, title, author, publisher, publicationYear = year });
        }
        catch (Exception)
        {
            return StatusCode(502, new { error = "Could not reach Open Library ISBN lookup." });
        }
    }

    [Authorize(Policy = Permissions.BooksManage)]
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateBookRequest request, CancellationToken ct)
    {
        var result = await bookService.CreateAsync(request, ct);
        return result.Succeeded
            ? CreatedAtAction(nameof(GetById), new { id = result.Data!.Id }, result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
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
}
