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
public class FinesController(IFineService fineService, IMemberService memberService) : ControllerBase
{
    [Authorize(Policy = Permissions.FinesView)]
    [HttpGet("fines")]
    public async Task<IActionResult> Search(
        [FromQuery] Guid? memberId,
        [FromQuery] FineStatus? status,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        var isStaff = User.HasClaim(Permissions.ClaimType, Permissions.FinesManage);
        if (!isStaff)
        {
            var userId = GetUserId();
            if (!userId.HasValue) return Unauthorized();
            var profile = await memberService.GetOwnProfileAsync(userId.Value, ct);
            if (!profile.Succeeded)
            {
                return Ok(new PagedResult<FineResponse>([], 0, page, pageSize));
            }
            memberId = profile.Data!.Id;
        }

        var result = await fineService.SearchAsync(memberId, status, page, pageSize, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.FinesView)]
    [HttpGet("members/{id:guid}/fines")]
    public async Task<IActionResult> GetForMember(
        Guid id,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        var isStaff = User.HasClaim(Permissions.ClaimType, Permissions.FinesManage);
        if (!isStaff)
        {
            var userId = GetUserId();
            if (!userId.HasValue) return Unauthorized();
            var profile = await memberService.GetOwnProfileAsync(userId.Value, ct);
            if (!profile.Succeeded || profile.Data!.Id != id)
            {
                return Forbid();
            }
        }

        var result = await fineService.GetFinesForMemberAsync(id, page, pageSize, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.FinesManage)]
    [HttpPost("fines/lost")]
    public async Task<IActionResult> CreateLostFine([FromBody] CreateOtherFineRequest request, CancellationToken ct)
    {
        var result = await fineService.CreateLostFineAsync(request, ct);
        return result.Succeeded
            ? StatusCode(result.StatusCode, result.Data)
            : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.FinesManage)]
    [HttpPost("fines/damaged")]
    public async Task<IActionResult> CreateDamagedFine([FromBody] CreateOtherFineRequest request, CancellationToken ct)
    {
        var result = await fineService.CreateDamagedFineAsync(request, ct);
        return result.Succeeded
            ? StatusCode(result.StatusCode, result.Data)
            : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.FinesManage)]
    [HttpPost("fines/{id:guid}/payments")]
    public async Task<IActionResult> RecordPayment(Guid id, [FromBody] RecordPaymentRequest request, CancellationToken ct)
    {
        var result = await fineService.RecordPaymentAsync(id, request, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.FinesManage)]
    [HttpPost("fines/{id:guid}/waive")]
    public async Task<IActionResult> Waive(Guid id, [FromBody] WaiveFineRequest request, CancellationToken ct)
    {
        var userId = GetUserId();
        if (!userId.HasValue) return Unauthorized();

        var result = await fineService.WaiveAsync(id, request, userId.Value, ct);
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
