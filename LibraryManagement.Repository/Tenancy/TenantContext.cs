using LibraryManagement.Core.Interfaces;

namespace LibraryManagement.Repository.Tenancy;

public class TenantContext : ITenantContext
{
    public Guid? CurrentTenantId { get; private set; }
    public string? TenantSubdomain { get; private set; }

    public void SetTenant(Guid tenantId, string subdomain)
    {
        CurrentTenantId = tenantId;
        TenantSubdomain = subdomain;
    }
}
