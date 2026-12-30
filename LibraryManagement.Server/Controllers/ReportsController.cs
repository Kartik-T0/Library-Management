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

        return IsCsvRequested(format)
            ? File(reportService.FormatMonthlyCountCsv(result.Data!), "text/csv; charset=utf-8", "borrows-per-month.csv")
            : Ok(result.Data);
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

        return IsCsvRequested(format)
            ? File(reportService.FormatMostBorrowedCsv(result.Data!), "text/csv; charset=utf-8", "most-borrowed-titles.csv")
            : Ok(result.Data);
    }

    [HttpGet("overdue-by-member")]
    public async Task<IActionResult> GetOverdueByMember(
        [FromQuery] string? format,
        CancellationToken ct)
    {
        var result = await reportService.GetOverdueByMemberAsync(ct);
        if (!result.Succeeded) return Problem(detail: result.Error, statusCode: result.StatusCode);

        return IsCsvRequested(format)
            ? File(reportService.FormatOverdueByMemberCsv(result.Data!), "text/csv; charset=utf-8", "overdue-by-member.csv")
            : Ok(result.Data);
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

        return IsCsvRequested(format)
            ? File(reportService.FormatFinesCollectedCsv(result.Data!), "text/csv; charset=utf-8", "fines-collected-per-month.csv")
            : Ok(result.Data);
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

        return IsCsvRequested(format)
            ? File(reportService.FormatMonthlyCountCsv(result.Data!), "text/csv; charset=utf-8", "new-members-per-month.csv")
            : Ok(result.Data);
    }

    private bool IsCsvRequested(string? format) =>
        string.Equals(format?.Trim(), "csv", StringComparison.OrdinalIgnoreCase)
        || Request.Headers.Accept.Any(h => h is not null && h.Contains("text/csv", StringComparison.OrdinalIgnoreCase));
}
