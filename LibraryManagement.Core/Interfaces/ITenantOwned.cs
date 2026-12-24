namespace LibraryManagement.Core.Interfaces;

public interface ITenantOwned
{
    Guid TenantId { get; set; }
}
