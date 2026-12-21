using System.Text.Json;
using LibrarayManagment.Core.Entities;
using LibrarayManagment.Core.Enums;
using LibrarayManagment.Core.Interfaces;
using LibrarayManagment.Repository.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace LibrarayManagment.Repository.Auditing;

public class AuditSaveChangesInterceptor(
    ITenantContext? tenantContext = null,
    ICurrentUserContext? currentUserContext = null) : SaveChangesInterceptor
{
    private static readonly HashSet<Type> ExcludedEntityTypes =
    [
        typeof(AuditEntry),
        typeof(RefreshToken),
        typeof(ProfileOtp)
    ];

    private static readonly HashSet<string> ExcludedPropertyNames = new(StringComparer.OrdinalIgnoreCase)
    {
        "PasswordHash",
        "SecurityStamp",
        "ConcurrencyStamp",
        "TokenHash",
        "OtpHash",
        "Code",
        "Password",
        "RowVersion"
    };

    public override InterceptionResult<int> SavingChanges(
        DbContextEventData eventData,
        InterceptionResult<int> result)
    {
        if (eventData.Context is LibraryDbContext db)
        {
            var entries = BuildAuditEntries(db);
            if (entries.Count > 0)
            {
                var prevHash = AuditHashHelper.GetLatestHash(db, entries[0].TenantId);
                AppendChainedEntries(db, entries, prevHash);
            }
        }
        return base.SavingChanges(eventData, result);
    }

    public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData,
        InterceptionResult<int> result,
        CancellationToken cancellationToken = default)
    {
        if (eventData.Context is LibraryDbContext db)
        {
            var entries = BuildAuditEntries(db);
            if (entries.Count > 0)
            {
                var prevHash = await AuditHashHelper.GetLatestHashAsync(db, entries[0].TenantId, cancellationToken);
                AppendChainedEntries(db, entries, prevHash);
            }
        }
        return await base.SavingChangesAsync(eventData, result, cancellationToken);
    }

    private List<AuditEntry> BuildAuditEntries(LibraryDbContext db)
    {
        // Rule 14: do not record background jobs or unauthenticated system/seeding work.
        if (currentUserContext is null || !currentUserContext.IsAuthenticatedRequest)
        {
            return [];
        }

        if (tenantContext?.CurrentTenantId is not Guid tenantId)
        {
            return [];
        }

        var userId = currentUserContext.UserId;
        var userName = string.IsNullOrWhiteSpace(currentUserContext.UserName)
            ? "Unknown"
            : currentUserContext.UserName.Trim();

        var nowUtc = DateTime.UtcNow;
        var auditRows = new List<AuditEntry>();

        foreach (var entry in db.ChangeTracker.Entries().ToList())
        {
            if (entry.State is not (EntityState.Added or EntityState.Modified or EntityState.Deleted))
                continue;

            var clrType = entry.Entity.GetType();
            if (ExcludedEntityTypes.Contains(clrType))
                continue;

            // Rule 1: audit all tenant-owned entities.
            if (entry.Entity is not ITenantOwned)
                continue;

            var action = entry.State switch
            {
                EntityState.Added => AuditAction.Created,
                EntityState.Modified => AuditAction.Updated,
                EntityState.Deleted => AuditAction.Deleted,
                _ => throw new InvalidOperationException()
            };

            var changesJson = BuildChangesJson(entry, action);
            if (action == AuditAction.Updated && changesJson is null)
                continue;

            var entityId = ResolveEntityId(entry);
            auditRows.Add(new AuditEntry
            {
                Id = Guid.NewGuid(),
                TenantId = tenantId,
                UserId = userId,
                UserName = userName,
                Action = action,
                EntityType = clrType.Name,
                EntityId = entityId,
                ChangedOnUtc = nowUtc,
                ChangesJson = changesJson
            });
        }

        return auditRows;
    }

    private static void AppendChainedEntries(LibraryDbContext db, List<AuditEntry> entries, string initialPrevHash)
    {
        var prevHash = initialPrevHash;
        foreach (var audit in entries)
        {
            audit.PreviousHash = prevHash;
            audit.EntryHash = AuditHashHelper.ComputeEntryHash(audit);
            prevHash = audit.EntryHash;
            db.AuditEntries.Add(audit);
        }
    }

    private static string? BuildChangesJson(EntityEntry entry, AuditAction action)
    {
        if (action == AuditAction.Created)
        {
            var after = new Dictionary<string, object?>();
            foreach (var prop in entry.Properties)
            {
                if (ExcludedPropertyNames.Contains(prop.Metadata.Name)) continue;
                after[prop.Metadata.Name] = NormalizeValue(prop.CurrentValue);
            }
            return JsonSerializer.Serialize(new { after });
        }

        if (action == AuditAction.Deleted)
        {
            var before = new Dictionary<string, object?>();
            foreach (var prop in entry.Properties)
            {
                if (ExcludedPropertyNames.Contains(prop.Metadata.Name)) continue;
                before[prop.Metadata.Name] = NormalizeValue(prop.OriginalValue);
            }
            return JsonSerializer.Serialize(new { before });
        }

        // Rule 4: store only the changed fields (before & after) for updates.
        var diff = new Dictionary<string, object?>();
        foreach (var prop in entry.Properties)
        {
            if (ExcludedPropertyNames.Contains(prop.Metadata.Name)) continue;
            if (!prop.IsModified) continue;
            if (Equals(prop.OriginalValue, prop.CurrentValue)) continue;

            diff[prop.Metadata.Name] = new
            {
                before = NormalizeValue(prop.OriginalValue),
                after = NormalizeValue(prop.CurrentValue)
            };
        }

        return diff.Count == 0 ? null : JsonSerializer.Serialize(diff);
    }

    private static string ResolveEntityId(EntityEntry entry)
    {
        var pk = entry.Properties.FirstOrDefault(p => p.Metadata.IsPrimaryKey());
        return pk?.CurrentValue?.ToString() ?? pk?.OriginalValue?.ToString() ?? string.Empty;
    }

    private static object? NormalizeValue(object? val) =>
        val is Enum ? val.ToString() : val;
}
