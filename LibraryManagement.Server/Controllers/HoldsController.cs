using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using LibraryManagement.Core.Enums;
using LibraryManagement.Core.Security;
using LibraryManagement.Service.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LibraryManagement.Server.Controllers;

[ApiController]
[Route("api")]
public class HoldsController(IHoldService holdService) : ControllerBase
{
    [Authorize(Policy = Permissions.HoldsPlace)]
    [HttpPost("holds")]
    public async Task<IActionResult> Place([FromBody] PlaceHoldRequest request, CancellationToken ct)
    {
        var isStaff = User.HasClaim(Permissions.ClaimType, Permissions.HoldsManage);
        var result = await holdService.PlaceAsync(request, GetUserId(), isStaff, ct);
        return result.Succeeded
            ? StatusCode(result.StatusCode, result.Data)
            : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.HoldsPlace)]
    [HttpDelete("holds/{id:guid}")]
    public async Task<IActionResult> Cancel(Guid id, CancellationToken ct)
    {
        var isStaff = User.HasClaim(Permissions.ClaimType, Permissions.HoldsManage);
        var result = await holdService.CancelAsync(id, GetUserId(), isStaff, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.HoldsPlace)]
    [HttpGet("holds")]
    public async Task<IActionResult> Search(
        [FromQuery] Guid? memberId,
        [FromQuery] HoldStatus? status,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        var isStaff = User.HasClaim(Permissions.ClaimType, Permissions.HoldsManage);
        var result = await holdService.SearchForCallerAsync(memberId, status, GetUserId(), isStaff, page, pageSize, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    private Guid? GetUserId()
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);
        return Guid.TryParse(raw, out var id) ? id : null;
    }
}
