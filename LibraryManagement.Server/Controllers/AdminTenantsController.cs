using LibraryManagement.Core.Security;
using LibraryManagement.Service.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace LibraryManagement.Server.Controllers;

[ApiController]
[Route("api/admin/tenants")]
public class AdminTenantsController(ITenantService tenantService, IConfiguration configuration) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List(CancellationToken ct)
    {
        if (!IsAuthorized()) return Unauthorized();

        var result = await tenantService.ListAllAsync(ct);
        return result.Succeeded
            ? Ok(result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateTenantRequest request, CancellationToken ct)
    {
        if (!IsAuthorized()) return Unauthorized();

        var result = await tenantService.CreateAsync(request, ct);
        return result.Succeeded
            ? CreatedAtAction(nameof(List), new { id = result.Data!.Id }, result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

    [HttpPatch("{id:guid}/active")]
    public async Task<IActionResult> SetActive(Guid id, [FromBody] SetTenantActiveRequest request, CancellationToken ct)
    {
        if (!IsAuthorized()) return Unauthorized();

        var result = await tenantService.SetActiveAsync(id, request.IsActive, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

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
}
