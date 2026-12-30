using LibraryManagement.Core.Entities;

namespace LibraryManagement.Service.Interfaces;

public record PublicTenantDto(Guid Id, string Name, string Subdomain);

public record CurrentTenantDto(
    Guid Id,
    string Name,
    string Subdomain,
    string LogoUrl,
    string ThemeColor);

public record CreateTenantRequest(
    string Name,
    string Subdomain,
    string? LogoUrl,
    string? ThemeColor);

public record SetTenantActiveRequest(bool IsActive);

public interface ITenantService
{
    Task<ServiceResult<IReadOnlyList<PublicTenantDto>>> ListActiveAsync(CancellationToken ct = default);
    Task<ServiceResult<CurrentTenantDto>> GetCurrentAsync(CancellationToken ct = default);
    Task<ServiceResult<IReadOnlyList<Tenant>>> ListAllAsync(CancellationToken ct = default);
    Task<ServiceResult<Tenant>> CreateAsync(CreateTenantRequest request, CancellationToken ct = default);
    Task<ServiceResult<Tenant>> SetActiveAsync(Guid id, bool isActive, CancellationToken ct = default);
}
