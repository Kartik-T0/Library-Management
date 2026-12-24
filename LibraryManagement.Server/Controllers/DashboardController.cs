using LibraryManagement.Core.Security;
using LibraryManagement.Service.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LibraryManagement.Server.Controllers;

[ApiController]
[Route("api/dashboard")]
[Authorize(Policy = Permissions.ReportsView)]
public class DashboardController(IDashboardService dashboardService) : ControllerBase
{
    [HttpGet("counts")]
    public async Task<IActionResult> GetCounts(CancellationToken ct)
    {
        var result = await dashboardService.GetCountsAsync(ct);
        return result.Succeeded
            ? Ok(result.Data)
            : Problem(detail: result.Error, statusCode: result.StatusCode);
    }
}
