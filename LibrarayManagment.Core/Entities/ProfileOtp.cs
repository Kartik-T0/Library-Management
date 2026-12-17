using LibrarayManagment.Core.Interfaces;

namespace LibrarayManagment.Core.Entities;

public class ProfileOtp : ITenantOwned
{
    public Guid Id { get; set; }
    public Guid TenantId { get; set; }
    public Guid MemberId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string? PendingEmail { get; set; }
    public string? PendingPhone { get; set; }
    public DateTime ExpiresOnUtc { get; set; }
    public bool Used { get; set; }
}
