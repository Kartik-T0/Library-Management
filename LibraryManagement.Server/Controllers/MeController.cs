using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using LibraryManagement.Core.Security;
using LibraryManagement.Service.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LibraryManagement.Server.Controllers;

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

    [HttpDelete("member-profile")]
    public async Task<IActionResult> DeleteProfile(CancellationToken ct)
    {
        if (!TryGetUserId(out var userId)) return Unauthorized();

        var own = await memberService.GetOwnProfileAsync(userId, ct);
        if (!own.Succeeded) return Problem(detail: own.Error, statusCode: own.StatusCode);

        var result = await memberService.DeleteCompletelyAsync(own.Data!.Id, ct);
        return result.Succeeded ? NoContent() : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    private bool TryGetUserId(out Guid userId)
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);
        return Guid.TryParse(raw, out userId);
    }
}
