using System.Text.RegularExpressions;
using LibraryManagement.Core.Entities;
using LibraryManagement.Core.Security;
using LibraryManagement.Repository.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Server.Controllers;

[ApiController]
[Route("api/admin/tenants")]
public partial class AdminTenantsController(LibraryDbContext db, IConfiguration configuration) : ControllerBase
{
    [GeneratedRegex("^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$")]
    private static partial Regex SubdomainRegex();

    [HttpGet]
    public async Task<IActionResult> List(CancellationToken ct)
    {
        if (!IsAuthorized()) return Unauthorized();

        var tenants = await db.Tenants
            .AsNoTracking()
            .OrderBy(t => t.Name)
            .ToListAsync(ct);

        return Ok(tenants);
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateTenantRequest request, CancellationToken ct)
    {
        if (!IsAuthorized()) return Unauthorized();

        var subdomain = request.Subdomain.Trim().ToLowerInvariant();
        if (!SubdomainRegex().IsMatch(subdomain))
        {
            return BadRequest(new { error = "Invalid subdomain format. Use lowercase letters, digits, and hyphens." });
        }

        if (await db.Tenants.AnyAsync(t => t.Subdomain == subdomain, ct))
        {
            return Conflict(new { error = $"Subdomain '{subdomain}' is already taken." });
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

        return CreatedAtAction(nameof(List), new { id = tenant.Id }, tenant);
    }

    [HttpPatch("{id:guid}/active")]
    public async Task<IActionResult> SetActive(Guid id, [FromBody] SetTenantActiveRequest request, CancellationToken ct)
    {
        if (!IsAuthorized()) return Unauthorized();

        var tenant = await db.Tenants.FirstOrDefaultAsync(t => t.Id == id, ct);
        if (tenant is null) return NotFound();

        tenant.IsActive = request.IsActive;
        await db.SaveChangesAsync(ct);

        return Ok(tenant);
    }

    [Authorize(Policy = Permissions.TenantManage)]
    [HttpPost("~/api/admin/tenants-check")]
    public IActionResult CheckTenantManage() => Ok(new { message = "Access granted: tenant.manage" });

    private bool IsAuthorized()
    {
        if (User.Identity?.IsAuthenticated == true)
        {
            return User.HasClaim(Permissions.ClaimType, Permissions.TenantManage);
        }

        var expectedKey = configuration["SuperAdminKey"];
        if (string.IsNullOrWhiteSpace(expectedKey)) return false;

        return Request.Headers.TryGetValue("X-Super-Admin-Key", out var provided)
            && string.Equals(provided.ToString(), expectedKey, StringComparison.Ordinal);
    }

    public record CreateTenantRequest(string Name, string Subdomain, string? LogoUrl, string? ThemeColor);
    public record SetTenantActiveRequest(bool IsActive);
}
