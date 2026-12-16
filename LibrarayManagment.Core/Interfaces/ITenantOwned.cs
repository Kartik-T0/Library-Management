namespace LibrarayManagment.Core.Interfaces;

public interface ITenantOwned
{
    Guid TenantId { get; set; }
}
