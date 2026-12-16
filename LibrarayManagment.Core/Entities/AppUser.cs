using LibrarayManagment.Core.Interfaces;
using Microsoft.AspNetCore.Identity;

namespace LibrarayManagment.Core.Entities;

public class AppUser : IdentityUser<Guid>, ITenantOwned
{
    public Guid TenantId { get; set; }
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}
