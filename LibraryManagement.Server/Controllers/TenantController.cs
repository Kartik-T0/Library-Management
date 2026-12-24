using LibraryManagement.Core.Interfaces;
using LibraryManagement.Repository.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Server.Controllers;

[ApiController]
[Route("api/tenant")]
public class TenantController(LibraryDbContext db, ITenantContext tenantContext) : ControllerBase
{
    [HttpGet("list")]
    public async Task<IActionResult> ListActive(CancellationToken ct)
    {
        var tenants = await db.Tenants
            .AsNoTracking()
            .Where(t => t.IsActive)
            .OrderBy(t => t.Name)
            .Select(t => new { t.Id, t.Name, t.Subdomain })
            .ToListAsync(ct);

        return Ok(tenants);
    }

    [HttpGet("current")]
    public async Task<IActionResult> GetCurrent(CancellationToken ct)
    {
        if (tenantContext.CurrentTenantId is not Guid tenantId)
        {
            return NotFound(new { error = "Tenant not found." });
        }

        var tenant = await db.Tenants
            .AsNoTracking()
            .Where(t => t.Id == tenantId && t.IsActive)
            .Select(t => new
            {
                t.Id,
                t.Name,
                t.Subdomain,
                t.LogoUrl,
                t.ThemeColor
            })
            .FirstOrDefaultAsync(ct);

        return tenant is null ? NotFound(new { error = "Tenant not found." }) : Ok(tenant);
    }
}
