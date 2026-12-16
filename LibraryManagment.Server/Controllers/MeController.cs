using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using LibrarayManagment.Core.Security;
using LibrarayManagment.Service.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LibraryManagment.Server.Controllers;

[ApiController]
[Route("api/me")]
[Authorize(Policy = Permissions.MembersView)]
public class MeController(IMemberService memberService) : ControllerBase
{
    [HttpGet("member-profile")]
    public async Task<IActionResult> GetProfile(CancellationToken ct)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();

        var result = await memberService.GetOwnProfileAsync(userId, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

    [HttpPut("member-profile")]
    public async Task<IActionResult> UpdateProfile([FromBody] UpdateOwnProfileRequest request, CancellationToken ct)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();

        var result = await memberService.UpdateOwnProfileAsync(userId, request, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

    private bool TryGetUserId(out Guid userId)
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);
        return Guid.TryParse(raw, out userId);
    }
}
