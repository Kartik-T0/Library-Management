using LibraryManagement.Core.Interfaces;

namespace LibraryManagement.Core.Entities;

public class Notice : ITenantOwned
{
    public Guid Id { get; set; }
    public Guid TenantId { get; set; }
    public Guid MemberId { get; set; }
    public string Kind { get; set; } = string.Empty; // e.g. HoldReady, OverdueFine, RenewalApproved
    public string SourceKey { get; set; } = string.Empty; // unique key for syncing/removing stale notices
    public string Message { get; set; } = string.Empty;
    public DateTime CreatedOnUtc { get; set; }
}
