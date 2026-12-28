using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using LibraryManagement.Core.Security;
using LibraryManagement.Service.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LibraryManagement.Server.Controllers;

[ApiController]
[Route("api")]
public class MemberPortalController(IMemberPortalService portalService) : ControllerBase
{
    [Authorize(Policy = Permissions.MembersView)]
    [HttpGet("me/summary")]
    public async Task<IActionResult> GetSummary(CancellationToken ct)
    {
        var userId = GetUserId();
        if (!userId.HasValue) return Unauthorized();
        var result = await portalService.GetSummaryAsync(userId.Value, ct);
        return result.Succeeded ? Ok(result.Data) : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.LoansView)]
    [HttpGet("me/borrows")]
    public async Task<IActionResult> GetHistory([FromQuery] int page = 1, [FromQuery] int pageSize = 20, CancellationToken ct = default)
    {
        var userId = GetUserId();
        if (!userId.HasValue) return Unauthorized();
        var result = await portalService.GetHistoryAsync(userId.Value, page, pageSize, ct);
        return result.Succeeded ? Ok(result.Data) : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.MembersView)]
    [HttpGet("me/notices")]
    public async Task<IActionResult> GetNotices(CancellationToken ct)
    {
        var userId = GetUserId();
        if (!userId.HasValue) return Unauthorized();
        var result = await portalService.GetNoticesAsync(userId.Value, ct);
        return result.Succeeded ? Ok(result.Data) : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.BooksView)]
    [HttpGet("announcements")]
    public async Task<IActionResult> GetAnnouncements(CancellationToken ct)
    {
        var result = await portalService.GetAnnouncementsAsync(ct);
        return result.Succeeded ? Ok(result.Data) : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.AnnouncementsManage)]
    [HttpPost("announcements")]
    public async Task<IActionResult> CreateAnnouncement([FromBody] CreateAnnouncementRequest request, CancellationToken ct)
    {
        var userId = GetUserId();
        if (!userId.HasValue) return Unauthorized();
        var name = User.FindFirstValue("name") ?? User.FindFirstValue(ClaimTypes.Email) ?? "Librarian";
        var result = await portalService.CreateAnnouncementAsync(request, userId.Value, name, ct);
        return result.Succeeded ? StatusCode(result.StatusCode, result.Data) : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.AnnouncementsManage)]
    [HttpDelete("announcements/{id:guid}")]
    public async Task<IActionResult> DeleteAnnouncement(Guid id, CancellationToken ct)
    {
        var result = await portalService.DeleteAnnouncementAsync(id, ct);
        return result.Succeeded ? NoContent() : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.MembersView)]
    [HttpPost("me/profile/otp")]
    public async Task<IActionResult> RequestOtp([FromBody] RequestProfileOtpRequest request, CancellationToken ct)
    {
        var userId = GetUserId();
        if (!userId.HasValue) return Unauthorized();
        var result = await portalService.RequestProfileOtpAsync(userId.Value, request, ct);
        return result.Succeeded ? Ok(new { message = result.Data }) : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.MembersView)]
    [HttpPost("me/profile/verify")]
    public async Task<IActionResult> VerifyOtp([FromBody] VerifyProfileOtpRequest request, CancellationToken ct)
    {
        var userId = GetUserId();
        if (!userId.HasValue) return Unauthorized();
        var result = await portalService.VerifyProfileUpdateAsync(userId.Value, request, ct);
        return result.Succeeded ? Ok(result.Data) : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.LoansView)]
    [HttpPost("me/borrows/{id:guid}/renew-request")]
    public async Task<IActionResult> RequestRenewal(Guid id, CancellationToken ct)
    {
        var userId = GetUserId();
        if (!userId.HasValue) return Unauthorized();
        var result = await portalService.RequestRenewalAsync(userId.Value, id, ct);
        return result.Succeeded ? StatusCode(result.StatusCode, result.Data) : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.LoansIssue)]
    [HttpGet("renewals/pending")]
    public async Task<IActionResult> GetPendingRenewals(CancellationToken ct)
    {
        var result = await portalService.GetPendingRenewalsAsync(ct);
        return result.Succeeded ? Ok(result.Data) : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.LoansIssue)]
    [HttpPost("renewals/{id:guid}/review")]
    public async Task<IActionResult> ReviewRenewal(Guid id, [FromQuery] bool approve, CancellationToken ct)
    {
        var userId = GetUserId();
        if (!userId.HasValue) return Unauthorized();
        var result = await portalService.ReviewRenewalAsync(id, approve, userId.Value, ct);
        return result.Succeeded ? Ok(result.Data) : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    private Guid? GetUserId()
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);
        return Guid.TryParse(raw, out var id) ? id : null;
    }
}
