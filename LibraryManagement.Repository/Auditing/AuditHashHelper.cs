using System.Security.Cryptography;
using System.Text;
using LibraryManagement.Core.Entities;
using LibraryManagement.Repository.Data;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Repository.Auditing;

public static class AuditHashHelper
{
    public static string ComputeEntryHash(AuditEntry entry)
    {
        var payload = string.Join('|',
            entry.Id.ToString("D"),
            entry.TenantId.ToString("D"),
            entry.UserId?.ToString("D") ?? string.Empty,
            entry.UserName,
            entry.Action.ToString(),
            entry.EntityType,
            entry.EntityId,
            entry.ChangedOnUtc.ToUniversalTime().ToString("O"),
            entry.ChangesJson ?? string.Empty,
            entry.PreviousHash);

        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(payload));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }

    public static async Task<string> GetLatestHashAsync(
        LibraryDbContext db,
        Guid tenantId,
        CancellationToken ct = default)
    {
        var latest = await db.AuditEntries
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(a => a.TenantId == tenantId)
            .OrderByDescending(a => a.ChangedOnUtc)
            .ThenByDescending(a => a.Id)
            .Select(a => a.EntryHash)
            .FirstOrDefaultAsync(ct);

        return latest ?? string.Empty;
    }

    public static string GetLatestHash(LibraryDbContext db, Guid tenantId)
    {
        var latest = db.AuditEntries
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(a => a.TenantId == tenantId)
            .OrderByDescending(a => a.ChangedOnUtc)
            .ThenByDescending(a => a.Id)
            .Select(a => a.EntryHash)
            .FirstOrDefault();

        return latest ?? string.Empty;
    }
}
