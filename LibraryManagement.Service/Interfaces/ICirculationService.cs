using System.ComponentModel.DataAnnotations;
using LibraryManagement.Core.Enums;

namespace LibraryManagement.Service.Interfaces;

public record LoanResponse(
    Guid Id,
    Guid BookCopyId,
    string Barcode,
    string BookTitle,
    Guid MemberId,
    string MemberName,
    DateTime IssuedOnUtc,
    DateTime DueOnUtc,
    DateTime? ReturnedOnUtc,
    int RenewalCount,
    LoanStatus Status,
    int OverdueDays = 0,
    decimal FineAccumulated = 0m,
    string Currency = "INR");

public record CirculationPolicyDto(
    int LoanPeriodDays,
    bool SkipWeekends,
    int MaxItemsPerMember,
    int MaxRenewals,
    bool AllowRenewalWhenOverdue,
    bool BlockRenewalWhenHeld,
    int GracePeriodDays,
    decimal DailyOverdueRate,
    decimal? FineBlockThreshold,
    DateTime? UpdatedAtUtc);

public class UpdateCirculationPolicyRequest
{
    [Range(1, 365)]
    public int LoanPeriodDays { get; set; } = 14;

    public bool SkipWeekends { get; set; }

    [Range(1, 100)]
    public int MaxItemsPerMember { get; set; } = 5;

    [Range(0, 20)]
    public int MaxRenewals { get; set; } = 2;

    public bool AllowRenewalWhenOverdue { get; set; }

    public bool BlockRenewalWhenHeld { get; set; } = true;

    [Range(0, 60)]
    public int GracePeriodDays { get; set; }

    [Range(0, 10000)]
    public decimal DailyOverdueRate { get; set; } = 5.00m;

    [Range(0, 10000)]
    public decimal? FineBlockThreshold { get; set; }
}

public class IssueLoanRequest
{
    [Required]
    public Guid BookCopyId { get; set; }

    [Required]
    public Guid MemberId { get; set; }

    [Range(1, 365)]
    public int? LoanDays { get; set; }
}

public class RenewLoanRequest
{
    [Range(1, 365)]
    public int? RenewalDays { get; set; }
}

public interface ICirculationService
{
    Task<ServiceResult<CirculationPolicyDto>> GetPolicyAsync(CancellationToken ct = default);
    Task<ServiceResult<CirculationPolicyDto>> UpdatePolicyAsync(UpdateCirculationPolicyRequest request, CancellationToken ct = default);
    Task<ServiceResult<LoanResponse>> IssueAsync(IssueLoanRequest request, CancellationToken ct = default);
    Task<ServiceResult<LoanResponse>> ReturnAsync(Guid loanId, CancellationToken ct = default);
    Task<ServiceResult<LoanResponse>> RenewAsync(Guid loanId, int? renewalDays = null, CancellationToken ct = default);
    Task<ServiceResult<PagedResult<LoanResponse>>> SearchAsync(Guid? memberId, LoanStatus? status, int page = 1, int pageSize = 20, CancellationToken ct = default);
    Task<ServiceResult<PagedResult<LoanResponse>>> GetOverdueAsync(int page = 1, int pageSize = 20, CancellationToken ct = default);
    Task<ServiceResult<PagedResult<LoanResponse>>> GetLoansForMemberAsync(Guid memberId, int page = 1, int pageSize = 20, CancellationToken ct = default);
}
