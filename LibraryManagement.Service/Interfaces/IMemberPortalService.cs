using System.ComponentModel.DataAnnotations;
using LibraryManagement.Core.Enums;

namespace LibraryManagement.Service.Interfaces;

public record MemberSummaryResponse(
    Guid MemberId,
    string MembershipId,
    string FullName,
    string Email,
    string Phone,
    MemberStatus Status,
    DateTime ExpiresOnUtc,
    int ActiveBorrowsCount,
    int ActiveHoldsCount,
    int UnpaidFinesCount,
    decimal UnpaidFinesAmount);

public record NoticeDto(Guid Id, string Kind, string Message, DateTime CreatedOnUtc);

public record AnnouncementDto(Guid Id, string Title, string Body, string CreatedByName, DateTime CreatedOnUtc, DateTime? ExpiresOnUtc = null);

public record RenewalRequestDto(
    Guid Id,
    Guid LoanId,
    string BookTitle,
    string Barcode,
    Guid MemberId,
    string MemberName,
    string Status,
    DateTime RequestedOnUtc);

public class CreateAnnouncementRequest
{
    [Required, MaxLength(120)]
    public string Title { get; set; } = string.Empty;

    [Required, MaxLength(1000)]
    public string Body { get; set; } = string.Empty;

    [Range(1, 7)]
    public int DurationDays { get; set; } = 7;
}

public class RequestProfileOtpRequest
{
    [EmailAddress, MaxLength(200)]
    public string? Email { get; set; }

    [MaxLength(30)]
    public string? Phone { get; set; }
}

public class VerifyProfileOtpRequest
{
    [Required, MaxLength(10)]
    public string Code { get; set; } = string.Empty;

    [MaxLength(100)]
    public string? FirstName { get; set; }

    [MaxLength(100)]
    public string? LastName { get; set; }
}

public interface IMemberPortalService
{
    Task<ServiceResult<MemberSummaryResponse>> GetSummaryAsync(Guid userId, CancellationToken ct = default);
    Task<ServiceResult<PagedResult<LoanResponse>>> GetHistoryAsync(Guid userId, int page = 1, int pageSize = 20, CancellationToken ct = default);
    Task<ServiceResult<IReadOnlyList<NoticeDto>>> GetNoticesAsync(Guid userId, CancellationToken ct = default);
    Task<ServiceResult<IReadOnlyList<AnnouncementDto>>> GetAnnouncementsAsync(CancellationToken ct = default);
    Task<ServiceResult<AnnouncementDto>> CreateAnnouncementAsync(CreateAnnouncementRequest request, Guid userId, string userName, CancellationToken ct = default);
    Task<ServiceResult<bool>> DeleteAnnouncementAsync(Guid id, CancellationToken ct = default);
    Task<ServiceResult<string>> RequestProfileOtpAsync(Guid userId, RequestProfileOtpRequest request, CancellationToken ct = default);
    Task<ServiceResult<MemberResponse>> VerifyProfileUpdateAsync(Guid userId, VerifyProfileOtpRequest request, CancellationToken ct = default);
    Task<ServiceResult<RenewalRequestDto>> RequestRenewalAsync(Guid userId, Guid loanId, CancellationToken ct = default);
    Task<ServiceResult<IReadOnlyList<RenewalRequestDto>>> GetPendingRenewalsAsync(CancellationToken ct = default);
    Task<ServiceResult<RenewalRequestDto>> ReviewRenewalAsync(Guid requestId, bool approve, Guid reviewerUserId, CancellationToken ct = default);
}
