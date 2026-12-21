using System.Text.Json;
using LibrarayManagment.Core.Entities;
using LibrarayManagment.Core.Enums;
using LibrarayManagment.Core.Interfaces;
using LibrarayManagment.Repository.Auditing;
using LibrarayManagment.Repository.Data;
using LibrarayManagment.Service.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace LibrarayManagment.Service.Services;

public class AuditQueryService(
    LibraryDbContext db,
    ITenantContext tenantContext,
    ICurrentUserContext currentUserContext) : IAuditQueryService
{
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
