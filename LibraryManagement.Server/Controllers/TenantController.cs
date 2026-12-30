using LibraryManagement.Service.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace LibraryManagement.Server.Controllers;

[ApiController]
[Route("api/tenant")]
public class TenantController(ITenantService tenantService) : ControllerBase
{
    [HttpGet("list")]
    public async Task<IActionResult> ListActive(CancellationToken ct)
    {
        var result = await tenantService.ListActiveAsync(ct);
        return result.Succeeded
            ? Ok(result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

    [HttpGet("current")]
    public async Task<IActionResult> GetCurrent(CancellationToken ct)
    {
        var result = await tenantService.GetCurrentAsync(ct);
        return result.Succeeded
            ? Ok(result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }
}
