namespace LibrarayManagment.Core.Interfaces;

public interface ITenantContext
{
    Guid? CurrentTenantId { get; }
    string? TenantSubdomain { get; }
}
