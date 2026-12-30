using LibraryManagement.Core.Enums;
using LibraryManagement.Core.Security;
using LibraryManagement.Service.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LibraryManagement.Server.Controllers;

[ApiController]
[Route("api")]
public class LoansController(ICirculationService circulationService) : ControllerBase
{
    [Authorize(Policy = Permissions.LoansIssue)]
    [HttpPost("loans")]
    public async Task<IActionResult> Issue([FromBody] IssueLoanRequest request, CancellationToken ct)
    {
        var result = await circulationService.IssueAsync(request, ct);
        return result.Succeeded
            ? StatusCode(result.StatusCode, result.Data)
            : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.LoansReturn)]
    [HttpPost("loans/{id:guid}/return")]
    public async Task<IActionResult> Return(Guid id, CancellationToken ct)
    {
        var result = await circulationService.ReturnAsync(id, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.LoansIssue)]
    [HttpPost("loans/{id:guid}/renew")]
    public async Task<IActionResult> Renew(Guid id, [FromBody] RenewLoanRequest? request, CancellationToken ct)
    {
        var result = await circulationService.RenewAsync(id, request?.RenewalDays, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.LoansView)]
    [HttpGet("loans")]
    public async Task<IActionResult> Search(
        [FromQuery] Guid? memberId,
        [FromQuery] LoanStatus? status,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        var result = await circulationService.SearchAsync(memberId, status, page, pageSize, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.LoansView)]
    [HttpGet("loans/overdue")]
    public async Task<IActionResult> GetOverdue(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        var result = await circulationService.GetOverdueAsync(page, pageSize, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.LoansView)]
    [HttpGet("members/{id:guid}/loans")]
    public async Task<IActionResult> GetForMember(
        Guid id,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        var result = await circulationService.GetLoansForMemberAsync(id, page, pageSize, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.LoansView)]
    [HttpGet("circulation/policy")]
    public async Task<IActionResult> GetPolicy(CancellationToken ct)
    {
        var result = await circulationService.GetPolicyAsync(ct);
        return result.Succeeded
            ? Ok(result.Data)
            : Problem(detail: result.Error, statusCode: result.StatusCode);
    }

    [Authorize(Policy = Permissions.TenantManage)]
    [HttpPut("circulation/policy")]
    public async Task<IActionResult> UpdatePolicy([FromBody] UpdateCirculationPolicyRequest request, CancellationToken ct)
    {
        var result = await circulationService.UpdatePolicyAsync(request, ct);
        return result.Succeeded
            ? Ok(result.Data)
            : Problem(detail: result.Error, statusCode: result.StatusCode);
    }
}
