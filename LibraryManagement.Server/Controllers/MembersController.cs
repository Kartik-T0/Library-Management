using System.Security.Claims;
using LibraryManagement.Core.Security;
using LibraryManagement.Service.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LibraryManagement.Server.Controllers;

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
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var result = await memberService.DeleteCompletelyAsync(id, ct);
        return result.Succeeded ? NoContent() : Problem(detail: result.Error, statusCode: result.StatusCode);
    }
}
