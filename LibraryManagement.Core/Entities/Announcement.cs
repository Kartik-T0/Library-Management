using LibraryManagement.Core.Interfaces;

namespace LibraryManagement.Core.Entities;

public class Announcement : ITenantOwned
{
    public Guid Id { get; set; }
    public Guid TenantId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Body { get; set; } = string.Empty;
    public Guid CreatedByUserId { get; set; }
    public string CreatedByName { get; set; } = string.Empty;
    public DateTime CreatedOnUtc { get; set; }
    public DateTime? ExpiresOnUtc { get; set; }
}
