using System.Security.Claims;
using LibrarayManagment.Core.Security;
using LibrarayManagment.Service.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LibraryManagment.Server.Controllers;

[ApiController]
[Route("api/members")]
public class MembersController(IMemberService memberService) : ControllerBase
{
    [Authorize(Policy = Permissions.MembersView)]
    [HttpGet]
    public async Task<IActionResult> Search(
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        if (!User.HasClaim(Permissions.ClaimType, Permissions.MembersManage))
        {
            return Forbid();
        }

        var result = await memberService.SearchAsync(search, page, pageSize, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

    [Authorize(Policy = Permissions.MembersView)]
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetById(Guid id, CancellationToken ct)
    {
        if (!User.HasClaim(Permissions.ClaimType, Permissions.MembersManage))
        {
            return Forbid();
        }

        var result = await memberService.GetByIdAsync(id, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

    [Authorize(Policy = Permissions.MembersManage)]
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateMemberRequest request, CancellationToken ct)
    {
        var result = await memberService.CreateAsync(request, ct);
        return result.Succeeded
            ? CreatedAtAction(nameof(GetById), new { id = result.Data!.Id }, result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

    [Authorize(Policy = Permissions.MembersManage)]
    [HttpPut("{id:guid}")]
    public async Task<IActionResult> Update(Guid id, [FromBody] UpdateMemberRequest request, CancellationToken ct)
    {
        var result = await memberService.UpdateAsync(id, request, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

    [Authorize(Policy = Permissions.MembersManage)]
    [HttpPatch("{id:guid}/status")]
    public async Task<IActionResult> SetStatus(Guid id, [FromBody] SetMemberStatusRequest request, CancellationToken ct)
    {
        var result = await memberService.SetStatusAsync(id, request.Status, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

    [Authorize(Policy = Permissions.MembersManage)]
    [HttpPost("{id:guid}/link-user")]
    public async Task<IActionResult> LinkUser(Guid id, [FromBody] LinkUserRequest request, CancellationToken ct)
    {
        var result = await memberService.LinkUserAsync(id, request.UserId, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : StatusCode(result.StatusCode, new { error = result.Error });
    }

    [Authorize(Policy = Permissions.MembersManage)]
    [HttpDelete("members/{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var result = await memberService.DeleteCompletelyAsync(id, ct);
        return result.Succeeded ? NoContent() : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.MembersView)]
    [HttpDelete("me/member-profile")]
    public async Task<IActionResult> DeleteOwnProfile(CancellationToken ct)
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue(System.IdentityModel.Tokens.Jwt.JwtRegisteredClaimNames.Sub);
        if (!Guid.TryParse(raw, out var userId)) return Unauthorized();
 
        var own = await memberService.GetOwnProfileAsync(userId, ct);
        if (!own.Succeeded) return Problem(detail: own.Error, statusCode: own.StatusCode);

        var result = await memberService.DeleteCompletelyAsync(own.Data!.Id, ct);
        return result.Succeeded ? NoContent() : Problem(detail: result.Error, statusCode: result.StatusCode);
    }
}
