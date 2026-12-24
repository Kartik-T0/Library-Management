using System.ComponentModel.DataAnnotations;
using LibraryManagement.Core.Entities;
using LibraryManagement.Core.Security;
using LibraryManagement.Repository.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Server.Controllers;

[ApiController]
[Route("api/admin/users")]
public class AdminUsersController(
    LibraryDbContext db,
    UserManager<AppUser> userManager,
    IConfiguration configuration) : ControllerBase
{
    [HttpPost("{id:guid}/roles")]
    public async Task<IActionResult> AssignRole(Guid id, [FromBody] AssignRoleDto dto, CancellationToken ct)
    {
        var authCheck = AuthorizeTenantAdminOrKey();
        if (authCheck is not null) return authCheck;

        if (!RoleNames.All.Contains(dto.Role, StringComparer.Ordinal))
        {
            return BadRequest(new { error = $"Invalid role '{dto.Role}'. Allowed: {string.Join(", ", RoleNames.All)}" });
        }

        var actingTenantId = await ResolveActingTenantIdAsync(ct);
        if (actingTenantId is null)
        {
            return BadRequest(new { error = "Tenant could not be determined. Provide a valid JWT or X-Tenant header." });
        }

        var user = await db.Users.IgnoreQueryFilters().FirstOrDefaultAsync(u => u.Id == id, ct);
        if (user is null)
        {
            return NotFound(new { error = "User not found." });
        }

        if (user.TenantId != actingTenantId.Value)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { error = "Cannot assign roles to a user belonging to another tenant." });
        }

        if (!await userManager.IsInRoleAsync(user, dto.Role))
        {
            var result = await userManager.AddToRoleAsync(user, dto.Role);
            if (!result.Succeeded)
            {
                return BadRequest(new { error = string.Join("; ", result.Errors.Select(e => e.Description)) });
            }
        }

        return Ok(new { userId = user.Id, email = user.Email, tenantId = user.TenantId, role = dto.Role });
    }

    private IActionResult? AuthorizeTenantAdminOrKey()
    {
        if (User.Identity?.IsAuthenticated == true)
        {
            return User.HasClaim(Permissions.ClaimType, Permissions.TenantManage)
                ? null
                : Forbid();
        }

        var expectedKey = configuration["SuperAdminKey"];
        if (!string.IsNullOrWhiteSpace(expectedKey)
            && Request.Headers.TryGetValue("X-Super-Admin-Key", out var provided)
            && string.Equals(provided.ToString(), expectedKey, StringComparison.Ordinal))
        {
            return null;
        }

        return Unauthorized();
    }

    private async Task<Guid?> ResolveActingTenantIdAsync(CancellationToken ct)
    {
        var claimTenant = User.FindFirst("tenant_id")?.Value;
        if (Guid.TryParse(claimTenant, out var tid))
        {
            return tid;
        }

        if (Request.Headers.TryGetValue("X-Tenant", out var headerVal))
        {
            var sub = headerVal.ToString().Trim().ToLowerInvariant();
            if (!string.IsNullOrWhiteSpace(sub))
            {
                return await db.Tenants
                    .AsNoTracking()
                    .Where(t => t.Subdomain == sub && t.IsActive)
                    .Select(t => (Guid?)t.Id)
                    .FirstOrDefaultAsync(ct);
            }
        }

        return null;
    }

    public class AssignRoleDto
    {
        [Required] public string Role { get; set; } = string.Empty;
    }
}
