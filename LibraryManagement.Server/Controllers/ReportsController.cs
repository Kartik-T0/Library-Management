using System.Globalization;
using System.Text;
using LibraryManagement.Core.Security;
using LibraryManagement.Service.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LibraryManagement.Server.Controllers;

[ApiController]
[Route("api/reports")]
[Authorize(Policy = Permissions.ReportsView)]
public class ReportsController(IReportService reportService) : ControllerBase
{
    [HttpGet("borrows-per-month")]
    public async Task<IActionResult> GetBorrowsPerMonth(
        [FromQuery] DateOnly? from,
        [FromQuery] DateOnly? to,
        [FromQuery] string? category,
        [FromQuery] string? format,
        CancellationToken ct)
    {
        var result = await reportService.GetBorrowsPerMonthAsync(from, to, category, ct);
        if (!result.Succeeded) return Problem(detail: result.Error, statusCode: result.StatusCode);

        if (IsCsvRequested(format))
        {
            return CsvFile(
                "borrows-per-month.csv",
                ["Year", "Month", "Label", "Count"],
                result.Data!.Select(r => new[]
                {
                    r.Year.ToString(CultureInfo.InvariantCulture),
                    r.Month.ToString(CultureInfo.InvariantCulture),
                    r.Label,
                    r.Count.ToString(CultureInfo.InvariantCulture)
                }));
        }

        return Ok(result.Data);
    }

    [HttpGet("most-borrowed")]
    public async Task<IActionResult> GetMostBorrowed(
        [FromQuery] string? period,
        [FromQuery] DateOnly? from,
        [FromQuery] DateOnly? to,
        [FromQuery] string? category,
        [FromQuery] int limit = 10,
        [FromQuery] string? format = null,
        CancellationToken ct = default)
    {
        var result = await reportService.GetMostBorrowedTitlesAsync(period, from, to, category, limit, ct);
        if (!result.Succeeded) return Problem(detail: result.Error, statusCode: result.StatusCode);

        if (IsCsvRequested(format))
        {
            return CsvFile(
                "most-borrowed-titles.csv",
                ["BookId", "Title", "Author", "Isbn", "Category", "BorrowCount"],
                result.Data!.Select(r => new[]
                {
                    r.BookId.ToString(),
                    r.Title,
                    r.Author,
                    r.Isbn,
                    r.Category,
                    r.BorrowCount.ToString(CultureInfo.InvariantCulture)
                }));
        }

        return Ok(result.Data);
    }

    [HttpGet("overdue-by-member")]
    public async Task<IActionResult> GetOverdueByMember(
        [FromQuery] string? format,
        CancellationToken ct)
    {
        var result = await reportService.GetOverdueByMemberAsync(ct);
        if (!result.Succeeded) return Problem(detail: result.Error, statusCode: result.StatusCode);

        if (IsCsvRequested(format))
        {
            return CsvFile(
                "overdue-by-member.csv",
                ["MemberId", "MembershipId", "MemberName", "Email", "OverdueCount", "EarliestDueOnUtc"],
                result.Data!.Select(r => new[]
                {
                    r.MemberId.ToString(),
                    r.MembershipId,
                    r.MemberName,
                    r.Email,
                    r.OverdueCount.ToString(CultureInfo.InvariantCulture),
                    r.EarliestDueOnUtc.ToString("O", CultureInfo.InvariantCulture)
                }));
        }

        return Ok(result.Data);
    }

    [HttpGet("fines-collected-per-month")]
    public async Task<IActionResult> GetFinesCollectedPerMonth(
        [FromQuery] DateOnly? from,
        [FromQuery] DateOnly? to,
        [FromQuery] string? format,
        CancellationToken ct)
    {
        var result = await reportService.GetFinesCollectedPerMonthAsync(from, to, ct);
        if (!result.Succeeded) return Problem(detail: result.Error, statusCode: result.StatusCode);

        if (IsCsvRequested(format))
        {
            return CsvFile(
                "fines-collected-per-month.csv",
                ["Year", "Month", "Label", "FineCount", "TotalAmount"],
                result.Data!.Select(r => new[]
                {
                    r.Year.ToString(CultureInfo.InvariantCulture),
                    r.Month.ToString(CultureInfo.InvariantCulture),
                    r.Label,
                    r.FineCount.ToString(CultureInfo.InvariantCulture),
                    r.TotalAmount.ToString("F2", CultureInfo.InvariantCulture)
                }));
        }

        return Ok(result.Data);
    }

    [HttpGet("new-members-per-month")]
    public async Task<IActionResult> GetNewMembersPerMonth(
        [FromQuery] DateOnly? from,
        [FromQuery] DateOnly? to,
        [FromQuery] string? format,
        CancellationToken ct)
    {
        var result = await reportService.GetNewMembersPerMonthAsync(from, to, ct);
        if (!result.Succeeded) return Problem(detail: result.Error, statusCode: result.StatusCode);

        if (IsCsvRequested(format))
        {
            return CsvFile(
                "new-members-per-month.csv",
                ["Year", "Month", "Label", "Count"],
                result.Data!.Select(r => new[]
                {
                    r.Year.ToString(CultureInfo.InvariantCulture),
                    r.Month.ToString(CultureInfo.InvariantCulture),
                    r.Label,
                    r.Count.ToString(CultureInfo.InvariantCulture)
                }));
        }

        return Ok(result.Data);
    }

    private bool IsCsvRequested(string? format) =>
        string.Equals(format?.Trim(), "csv", StringComparison.OrdinalIgnoreCase)
        || Request.Headers.Accept.Any(h => h is not null && h.Contains("text/csv", StringComparison.OrdinalIgnoreCase));

    private FileContentResult CsvFile(string fileName, string[] headers, IEnumerable<string[]> rows)
    {
        var sb = new StringBuilder();
        sb.AppendLine(string.Join(",", headers.Select(EscapeCsv)));
        foreach (var row in rows)
        {
            sb.AppendLine(string.Join(",", row.Select(EscapeCsv)));
        }

        return File(Encoding.UTF8.GetBytes(sb.ToString()), "text/csv; charset=utf-8", fileName);
    }

    private static string EscapeCsv(string? value)
    {
        if (string.IsNullOrEmpty(value)) return string.Empty;
        if (value.Contains(',') || value.Contains('"') || value.Contains('\n') || value.Contains('\r'))
        {
            return $"\"{value.Replace("\"", "\"\"")}\"";
        }
        return value;
    }
}
