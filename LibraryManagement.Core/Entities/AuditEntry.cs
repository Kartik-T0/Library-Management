using LibraryManagement.Core.Enums;

namespace LibraryManagement.Core.Entities;

/// <summary>
/// Immutable, tamper-evident audit log entry for a committed tenant data change or export.
/// Intentionally does not implement <see cref="ITenantOwned"/>; tenant isolation is enforced
/// explicitly via its EF Core configuration query filter.
/// </summary>
public class AuditEntry
{
    public Guid Id { get; set; }
    public Guid TenantId { get; set; }
    public Guid? UserId { get; set; }
    public string UserName { get; set; } = string.Empty;
    public AuditAction Action { get; set; }
    public string EntityType { get; set; } = string.Empty;
    public string EntityId { get; set; } = string.Empty;
    public DateTime ChangedOnUtc { get; set; }
    public string? ChangesJson { get; set; }
    public string PreviousHash { get; set; } = string.Empty;
    public string EntryHash { get; set; } = string.Empty;
}
