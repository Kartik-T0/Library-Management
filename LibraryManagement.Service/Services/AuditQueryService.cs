using System.Globalization;
using System.Text.Json;
using LibraryManagement.Core.Entities;
using LibraryManagement.Core.Enums;
using LibraryManagement.Core.Helpers;
using LibraryManagement.Core.Interfaces;
using LibraryManagement.Repository.Auditing;
using LibraryManagement.Repository.Data;
using LibraryManagement.Service.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Service.Services;

public class AuditQueryService(
    LibraryDbContext db,
    ITenantContext tenantContext,
    ICurrentUserContext currentUserContext) : IAuditQueryService
{
    public ServiceResult<AuditQueryFilter> BuildFilter(
        string? entityType,
        string? entityId,
        Guid? userId,
        string? action,
        DateOnly? from,
        DateOnly? to,
        int page = 1,
        int pageSize = 25)
    {
        AuditAction? parsedAction = null;
        if (!string.IsNullOrWhiteSpace(action))
        {
            if (!Enum.TryParse<AuditAction>(action.Trim(), ignoreCase: true, out var act))
            {
                return ServiceResult<AuditQueryFilter>.Fail(
                    "Invalid action. Allowed values: Created, Updated, Deleted, Exported.",
                    400);
            }
            parsedAction = act;
        }

        return ServiceResult<AuditQueryFilter>.Ok(
            new AuditQueryFilter(entityType, entityId, userId, parsedAction, from, to, page, pageSize));
    }
    public async Task<ServiceResult<AuditFilterOptionsDto>> GetFilterOptionsAsync(
        CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is null)
            return ServiceResult<AuditFilterOptionsDto>.Fail("Tenant context is missing.", 400);

        var users = await db.AuditEntries
            .AsNoTracking()
            .Where(a => a.UserId != null)
            .Select(a => new { UserId = a.UserId!.Value, a.UserName })
            .Distinct()
            .OrderBy(u => u.UserName)
            .Take(200)
            .Select(u => new AuditUserOptionDto(u.UserId, u.UserName))
            .ToListAsync(ct);

        var rawEntities = await db.AuditEntries
            .AsNoTracking()
            .Where(a => a.EntityId != "")
            .Select(a => new { a.EntityType, a.EntityId })
            .Distinct()
            .OrderBy(e => e.EntityType)
            .ThenBy(e => e.EntityId)
            .Take(500)
            .ToListAsync(ct);

        var labels = await ResolveEntityLabelsAsync(rawEntities.Select(e => (e.EntityType, e.EntityId)), ct);

        var entities = rawEntities
            .Select(e => new AuditEntityOptionDto(
                e.EntityType,
                e.EntityId,
                labels.GetValueOrDefault((e.EntityType, e.EntityId), e.EntityId)))
            .OrderBy(e => e.EntityType)
            .ThenBy(e => e.Label)
            .ToList();

        return ServiceResult<AuditFilterOptionsDto>.Ok(new AuditFilterOptionsDto(users, entities));
    }

    private async Task<Dictionary<(string EntityType, string EntityId), string>> ResolveEntityLabelsAsync(
        IEnumerable<(string EntityType, string EntityId)> items,
        CancellationToken ct)
    {
        var result = new Dictionary<(string, string), string>();
        var byType = items.GroupBy(x => x.EntityType);

        foreach (var group in byType)
        {
            var guids = group
                .Select(x => Guid.TryParse(x.EntityId, out var g) ? g : (Guid?)null)
                .Where(g => g.HasValue)
                .Select(g => g!.Value)
                .Distinct()
                .ToList();

            switch (group.Key)
            {
                case "Book" when guids.Count > 0:
                    foreach (var b in await db.Books.AsNoTracking().Where(x => guids.Contains(x.Id)).Select(x => new { x.Id, x.Title }).ToListAsync(ct))
                        result[("Book", b.Id.ToString())] = b.Title;
                    break;

                case "BookCopy" when guids.Count > 0:
                    foreach (var c in await db.BookCopies.AsNoTracking().Where(x => guids.Contains(x.Id)).Select(x => new { x.Id, x.Barcode, Title = x.Book != null ? x.Book.Title : null }).ToListAsync(ct))
                        result[("BookCopy", c.Id.ToString())] = c.Title is not null ? $"{c.Barcode} ({c.Title})" : c.Barcode;
                    break;

                case "Member" when guids.Count > 0:
                    foreach (var m in await db.Members.AsNoTracking().Where(x => guids.Contains(x.Id)).Select(x => new { x.Id, x.MembershipId, x.FirstName, x.LastName }).ToListAsync(ct))
                        result[("Member", m.Id.ToString())] = $"{m.MembershipId} - {m.FirstName} {m.LastName}".Trim();
                    break;

                case "Loan" when guids.Count > 0:
                    foreach (var l in await db.Loans.AsNoTracking().Where(x => guids.Contains(x.Id)).Select(x => new
                    {
                        x.Id,
                        MemberName = x.Member != null ? $"{x.Member.MembershipId} {x.Member.FirstName} {x.Member.LastName}".Trim() : null,
                        BookTitle = x.BookCopy != null && x.BookCopy.Book != null ? x.BookCopy.Book.Title : null
                    }).ToListAsync(ct))
                        result[("Loan", l.Id.ToString())] = $"{l.MemberName ?? "Member"} - {l.BookTitle ?? "Book"}";
                    break;

                case "Hold" when guids.Count > 0:
                    foreach (var h in await db.Holds.AsNoTracking().Where(x => guids.Contains(x.Id)).Select(h => new
                    {
                        h.Id,
                        MemberName = h.Member != null ? $"{h.Member.MembershipId} {h.Member.FirstName} {h.Member.LastName}".Trim() : null,
                        BookTitle = h.Book != null ? h.Book.Title : null
                    }).ToListAsync(ct))
                        result[("Hold", h.Id.ToString())] = $"{h.MemberName ?? "Member"} - {h.BookTitle ?? "Book"}";
                    break;

                case "Fine" when guids.Count > 0:
                    foreach (var f in await db.Fines.AsNoTracking().Where(x => guids.Contains(x.Id)).Select(x => new { x.Id, x.Amount, x.Currency, x.Reason }).ToListAsync(ct))
                        result[("Fine", f.Id.ToString())] = $"{f.Amount} {f.Currency} ({f.Reason})";
                    break;

                case "CirculationPolicy" when guids.Count > 0:
                    foreach (var p in await db.CirculationPolicies.AsNoTracking().Where(x => guids.Contains(x.Id)).Select(x => new { x.Id, x.LoanPeriodDays, x.MaxItemsPerMember }).ToListAsync(ct))
                        result[("CirculationPolicy", p.Id.ToString())] = $"Policy ({p.LoanPeriodDays}d, max {p.MaxItemsPerMember})";
                    break;

                case "AuditLog":
                    result[("AuditLog", "csv-export")] = "CSV Export";
                    break;
            }
        }

        return result;
    }

    public async Task<ServiceResult<PagedResult<AuditEntryDto>>> GetPagedAsync(
        AuditQueryFilter filter,
        CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is null)
            return ServiceResult<PagedResult<AuditEntryDto>>.Fail("Tenant context is missing.", 400);

        if (filter.Page < 1)
            return ServiceResult<PagedResult<AuditEntryDto>>.Fail("Page must be at least 1.", 400);

        if (filter.PageSize is < 1 or > 100)
            return ServiceResult<PagedResult<AuditEntryDto>>.Fail("PageSize must be between 1 and 100.", 400);

        if (filter.From.HasValue && filter.To.HasValue && filter.From.Value > filter.To.Value)
            return ServiceResult<PagedResult<AuditEntryDto>>.Fail("Invalid date range: 'from' must be on or before 'to'.", 400);

        var query = BuildFilteredQuery(filter);
        var total = await query.CountAsync(ct);

        var items = await query
            .OrderByDescending(a => a.ChangedOnUtc)
            .ThenByDescending(a => a.Id)
            .Skip((filter.Page - 1) * filter.PageSize)
            .Take(filter.PageSize)
            .Select(a => new AuditEntryDto(
                a.Id,
                a.UserId,
                a.UserName,
                a.Action,
                a.EntityType,
                a.EntityId,
                a.ChangedOnUtc,
                a.ChangesJson,
                a.PreviousHash,
                a.EntryHash))
            .ToListAsync(ct);

        return ServiceResult<PagedResult<AuditEntryDto>>.Ok(
            new PagedResult<AuditEntryDto>(items, total, filter.Page, filter.PageSize));
    }

    public async Task<ServiceResult<AuditEntryDto>> GetByIdAsync(
        Guid id,
        CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is null)
            return ServiceResult<AuditEntryDto>.Fail("Tenant context is missing.", 400);

        var item = await db.AuditEntries
            .AsNoTracking()
            .Where(a => a.Id == id)
            .Select(a => new AuditEntryDto(
                a.Id,
                a.UserId,
                a.UserName,
                a.Action,
                a.EntityType,
                a.EntityId,
                a.ChangedOnUtc,
                a.ChangesJson,
                a.PreviousHash,
                a.EntryHash))
            .FirstOrDefaultAsync(ct);

        return item is null
            ? ServiceResult<AuditEntryDto>.Fail("Audit entry not found.", 404)
            : ServiceResult<AuditEntryDto>.Ok(item);
    }

    public async Task<ServiceResult<IReadOnlyList<AuditEntryDto>>> ExportCsvAsync(
        AuditQueryFilter filter,
        CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is not Guid tenantId)
            return ServiceResult<IReadOnlyList<AuditEntryDto>>.Fail("Tenant context is missing.", 400);

        if (filter.From.HasValue && filter.To.HasValue && filter.From.Value > filter.To.Value)
            return ServiceResult<IReadOnlyList<AuditEntryDto>>.Fail("Invalid date range: 'from' must be on or before 'to'.", 400);

        var items = await BuildFilteredQuery(filter)
            .OrderByDescending(a => a.ChangedOnUtc)
            .ThenByDescending(a => a.Id)
            .Take(5000)
            .Select(a => new AuditEntryDto(
                a.Id,
                a.UserId,
                a.UserName,
                a.Action,
                a.EntityType,
                a.EntityId,
                a.ChangedOnUtc,
                a.ChangesJson,
                a.PreviousHash,
                a.EntryHash))
            .ToListAsync(ct);

        // Rule 12: CSV exports themselves are audited.
        var prevHash = await AuditHashHelper.GetLatestHashAsync(db, tenantId, ct);
        var exportAudit = new AuditEntry
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            UserId = currentUserContext.UserId,
            UserName = string.IsNullOrWhiteSpace(currentUserContext.UserName)
                ? "Unknown"
                : currentUserContext.UserName.Trim(),
            Action = AuditAction.Exported,
            EntityType = "AuditLog",
            EntityId = "csv-export",
            ChangedOnUtc = DateTime.UtcNow,
            ChangesJson = JsonSerializer.Serialize(new
            {
                exportedCount = items.Count,
                filter.EntityType,
                filter.EntityId,
                filter.UserId,
                Action = filter.Action?.ToString(),
                filter.From,
                filter.To
            }),
            PreviousHash = prevHash
        };
        exportAudit.EntryHash = AuditHashHelper.ComputeEntryHash(exportAudit);
        db.AuditEntries.Add(exportAudit);
        await db.SaveChangesAsync(ct);

        return ServiceResult<IReadOnlyList<AuditEntryDto>>.Ok(items);
    }

    public async Task<ServiceResult<byte[]>> ExportCsvBytesAsync(
        AuditQueryFilter filter,
        CancellationToken ct = default)
    {
        var exportResult = await ExportCsvAsync(filter, ct);
        if (!exportResult.Succeeded)
        {
            return ServiceResult<byte[]>.Fail(exportResult.Error ?? "Could not export audit CSV.", exportResult.StatusCode);
        }

        var bytes = CsvFormatter.FormatUtf8Bytes(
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

        return ServiceResult<byte[]>.Ok(bytes);
    }

    private IQueryable<AuditEntry> BuildFilteredQuery(AuditQueryFilter filter)
    {
        var query = db.AuditEntries.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(filter.EntityType))
        {
            var et = filter.EntityType.Trim().ToLower();
            query = query.Where(a => a.EntityType.ToLower() == et);
        }

        if (!string.IsNullOrWhiteSpace(filter.EntityId))
        {
            var eid = filter.EntityId.Trim();
            query = query.Where(a => a.EntityId == eid);
        }

        if (filter.UserId.HasValue)
        {
            query = query.Where(a => a.UserId == filter.UserId.Value);
        }

        if (filter.Action.HasValue)
        {
            query = query.Where(a => a.Action == filter.Action.Value);
        }

        if (filter.From.HasValue)
        {
            var fromUtc = filter.From.Value.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
            query = query.Where(a => a.ChangedOnUtc >= fromUtc);
        }

        if (filter.To.HasValue)
        {
            var toUtcExclusive = filter.To.Value.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
            query = query.Where(a => a.ChangedOnUtc < toUtcExclusive);
        }

        return query;
    }
}
