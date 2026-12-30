using System.Text.RegularExpressions;
using LibraryManagement.Core.Entities;
using LibraryManagement.Core.Interfaces;
using LibraryManagement.Repository.Data;
using LibraryManagement.Service.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Service.Services;

public partial class TenantService(LibraryDbContext db, ITenantContext tenantContext) : ITenantService
{
    [GeneratedRegex("^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$")]
    private static partial Regex SubdomainRegex();

    public async Task<ServiceResult<IReadOnlyList<PublicTenantDto>>> ListActiveAsync(CancellationToken ct = default)
    {
        var tenants = await db.Tenants
            .AsNoTracking()
            .Where(t => t.IsActive)
            .OrderBy(t => t.Name)
            .Select(t => new PublicTenantDto(t.Id, t.Name, t.Subdomain))
            .ToListAsync(ct);

        return ServiceResult<IReadOnlyList<PublicTenantDto>>.Ok(tenants);
    }

    public async Task<ServiceResult<CurrentTenantDto>> GetCurrentAsync(CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is not Guid tenantId)
        {
            return ServiceResult<CurrentTenantDto>.Fail("Tenant not found.", 404);
        }

        var tenant = await db.Tenants
            .AsNoTracking()
            .Where(t => t.Id == tenantId && t.IsActive)
            .Select(t => new CurrentTenantDto(t.Id, t.Name, t.Subdomain, t.LogoUrl, t.ThemeColor))
            .FirstOrDefaultAsync(ct);

        return tenant is null
            ? ServiceResult<CurrentTenantDto>.Fail("Tenant not found.", 404)
            : ServiceResult<CurrentTenantDto>.Ok(tenant);
    }

    public async Task<ServiceResult<IReadOnlyList<Tenant>>> ListAllAsync(CancellationToken ct = default)
    {
        var tenants = await db.Tenants
            .AsNoTracking()
            .OrderBy(t => t.Name)
            .ToListAsync(ct);

        return ServiceResult<IReadOnlyList<Tenant>>.Ok(tenants);
    }

    public async Task<ServiceResult<Tenant>> CreateAsync(CreateTenantRequest request, CancellationToken ct = default)
    {
        var subdomain = (request.Subdomain ?? string.Empty).Trim().ToLowerInvariant();
        if (!SubdomainRegex().IsMatch(subdomain))
        {
            return ServiceResult<Tenant>.Fail("Invalid subdomain format. Use lowercase letters, digits, and hyphens.", 400);
        }

        if (await db.Tenants.AnyAsync(t => t.Subdomain == subdomain, ct))
        {
            return ServiceResult<Tenant>.Fail($"Subdomain '{subdomain}' is already taken.", 409);
        }

        var tenant = new Tenant
        {
            Id = Guid.NewGuid(),
            Name = request.Name.Trim(),
            Subdomain = subdomain,
            LogoUrl = request.LogoUrl?.Trim() ?? string.Empty,
            ThemeColor = string.IsNullOrWhiteSpace(request.ThemeColor) ? "#1E40AF" : request.ThemeColor.Trim(),
            IsActive = true,
            CreatedAtUtc = DateTime.UtcNow
        };

        db.Tenants.Add(tenant);
        await db.SaveChangesAsync(ct);

        return ServiceResult<Tenant>.Ok(tenant, 201);
    }

    public async Task<ServiceResult<Tenant>> SetActiveAsync(Guid id, bool isActive, CancellationToken ct = default)
    {
        var tenant = await db.Tenants.FirstOrDefaultAsync(t => t.Id == id, ct);
        if (tenant is null)
        {
            return ServiceResult<Tenant>.Fail("Tenant not found.", 404);
        }

        tenant.IsActive = isActive;
        await db.SaveChangesAsync(ct);

        return ServiceResult<Tenant>.Ok(tenant);
    }
}
