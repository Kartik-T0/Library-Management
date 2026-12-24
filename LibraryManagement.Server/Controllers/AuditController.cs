using System.Globalization;
using System.Text;
using LibraryManagement.Core.Enums;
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
        AuditAction? parsedAction = null;
        if (!string.IsNullOrWhiteSpace(action))
        {
            if (!Enum.TryParse<AuditAction>(action.Trim(), ignoreCase: true, out var act))
            {
                return Problem(
                    detail: "Invalid action. Allowed values: Created, Updated, Deleted, Exported.",
                    statusCode: 400);
            }
            parsedAction = act;
        }

        var filter = new AuditQueryFilter(entityType, entityId, userId, parsedAction, from, to, page, pageSize);

        if (IsCsvRequested(format))
        {
            var exportResult = await auditQueryService.ExportCsvAsync(filter, ct);
            if (!exportResult.Succeeded)
            {
                return Problem(detail: exportResult.Error, statusCode: exportResult.StatusCode);
            }

            return CsvFile(
                "audit-log.csv",
                ["Id", "ChangedOnUtc", "UserId", "UserName", "Action", "EntityType", "EntityId", "ChangesJson", "PreviousHash", "EntryHash"],
                exportResult.Data!.Select(a => new[]
                {
                    a.Id.ToString(),
                    a.ChangedOnUtc.ToString("O", CultureInfo.InvariantCulture),
                    a.UserId?.ToString() ?? string.Empty,
                    a.UserName,
                    a.Action.ToString(),
                    a.EntityType,
                    a.EntityId,
                    a.ChangesJson ?? string.Empty,
                    a.PreviousHash,
                    a.EntryHash
                }));
        }

        var result = await auditQueryService.GetPagedAsync(filter, ct);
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

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetById(Guid id, CancellationToken ct)
    {
        var result = await auditQueryService.GetByIdAsync(id, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : Problem(detail: result.Error, statusCode: result.StatusCode);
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
