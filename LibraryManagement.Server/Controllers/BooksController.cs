using LibraryManagement.Core.Security;
using LibraryManagement.Service.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LibraryManagement.Server.Controllers;

[ApiController]
[Route("api/books")]
public class BooksController(IBookService bookService, IIsbnLookupService isbnLookupService) : ControllerBase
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
        return result.Succeeded
            ? PhysicalFile(result.Data.FullPath, result.Data.ContentType)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

    [Authorize(Policy = Permissions.BooksManage)]
    [HttpGet("isbn/{isbn}")]
    public async Task<IActionResult> LookupIsbn(string isbn, CancellationToken ct)
    {
        var result = await isbnLookupService.LookupByIsbnAsync(isbn, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

    [Authorize(Policy = Permissions.BooksManage)]
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateBookRequest request, CancellationToken ct)
    {
        var result = await isbnLookupService.CreateBookWithCoverAsync(request, ct);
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
    [HttpPost("{id:guid}/copies/batch")]
    public async Task<IActionResult> AddCopiesBatch(Guid id, [FromBody] AddCopiesBatchRequest request, CancellationToken ct)
    {
        var result = await bookService.AddCopiesBatchAsync(id, request, ct);
        return result.Succeeded
            ? StatusCode(result.StatusCode, result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

    [Authorize(Policy = Permissions.BooksManage)]
    [HttpPost("{id:guid}/copies/delete")]
    public async Task<IActionResult> DeleteCopiesBatch(Guid id, [FromBody] DeleteCopiesBatchRequest request, CancellationToken ct)
    {
        var result = await bookService.DeleteCopiesBatchAsync(id, request.CopyIds, ct);
        return result.Succeeded
            ? Ok(new { deletedCount = result.Data })
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

    [Authorize(Policy = Permissions.BooksManage)]
    [HttpDelete("{id:guid}/copies/{copyId:guid}")]
    public async Task<IActionResult> DeleteCopy(Guid id, Guid copyId, CancellationToken ct)
    {
        var result = await bookService.DeleteCopiesBatchAsync(id, [copyId], ct);
        return result.Succeeded
            ? NoContent()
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
