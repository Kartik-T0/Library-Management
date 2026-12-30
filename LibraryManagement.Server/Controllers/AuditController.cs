using LibraryManagement.Core.Security;
using LibraryManagement.Service.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LibraryManagement.Server.Controllers;

[ApiController]
[Route("api/audit")]
[Authorize(Policy = Permissions.AuditView)]
public class AuditController(IAuditQueryService auditQueryService) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetPaged(
        [FromQuery] string? entityType,
        [FromQuery] string? entityId,
        [FromQuery] Guid? userId,
        [FromQuery] string? action,
        [FromQuery] DateOnly? from,
        [FromQuery] DateOnly? to,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 25,
        [FromQuery] string? format = null,
        CancellationToken ct = default)
    {
        var filterResult = auditQueryService.BuildFilter(entityType, entityId, userId, action, from, to, page, pageSize);
        if (!filterResult.Succeeded)
        {
            return Problem(detail: filterResult.Error, statusCode: filterResult.StatusCode);
        }

        if (IsCsvRequested(format))
        {
            var exportResult = await auditQueryService.ExportCsvBytesAsync(filterResult.Data!, ct);
            return exportResult.Succeeded
                ? File(exportResult.Data!, "text/csv; charset=utf-8", "audit-log.csv")
                : Problem(detail: exportResult.Error, statusCode: exportResult.StatusCode);
        }

        var result = await auditQueryService.GetPagedAsync(filterResult.Data!, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [HttpGet("options")]
    public async Task<IActionResult> GetOptions(CancellationToken ct)
    {
        var result = await auditQueryService.GetFilterOptionsAsync(ct);
        return result.Succeeded
            ? Ok(result.Data)
            : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    private bool IsCsvRequested(string? format) =>
        string.Equals(format?.Trim(), "csv", StringComparison.OrdinalIgnoreCase)
        || Request.Headers.Accept.Any(h => h is not null && h.Contains("text/csv", StringComparison.OrdinalIgnoreCase));
}
