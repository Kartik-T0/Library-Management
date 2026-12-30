using System.ComponentModel.DataAnnotations;
using LibraryManagement.Core.Enums;

namespace LibraryManagement.Service.Interfaces;

public record MemberResponse(
    Guid Id,
    Guid? UserId,
    string MembershipId,
    string FirstName,
    string LastName,
    string Email,
    string Phone,
    MemberStatus Status,
    DateTime JoinedOnUtc,
    DateTime ExpiresOnUtc,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc,
    string Role = "Member",
    bool IsDeleted = false,
    DateTime? DeletedAtUtc = null);

public record PagedResult<T>(IReadOnlyList<T> Items, int TotalCount, int Page, int PageSize);

public class CreateMemberRequest
{
    [Required, MaxLength(100)]
    public string FirstName { get; set; } = string.Empty;

    [Required, MaxLength(100)]
    public string LastName { get; set; } = string.Empty;

    [Required, EmailAddress, MaxLength(256)]
    public string Email { get; set; } = string.Empty;

    [Required, RegularExpression(@"^\d{10}$", ErrorMessage = "Phone number must contain only digits and be exactly 10 digits.")]
    public string Phone { get; set; } = string.Empty;

    [MaxLength(32)]
    public string? Role { get; set; }

    [MaxLength(128)]
    public string? Password { get; set; }

    public DateTime? ExpiresOnUtc { get; set; }
}

public class UpdateMemberRequest
{
    [Required, MaxLength(100)]
    public string FirstName { get; set; } = string.Empty;

    [Required, MaxLength(100)]
    public string LastName { get; set; } = string.Empty;

    [Required, EmailAddress, MaxLength(256)]
    public string Email { get; set; } = string.Empty;

    [Required, RegularExpression(@"^\d{10}$", ErrorMessage = "Phone number must contain only digits and be exactly 10 digits.")]
    public string Phone { get; set; } = string.Empty;

    [MaxLength(32)]
    public string? Role { get; set; }

    [MaxLength(128)]
    public string? Password { get; set; }

    public DateTime? ExpiresOnUtc { get; set; }
}

public class UpdateOwnProfileRequest
{
    [Required, MaxLength(100)]
    public string FirstName { get; set; } = string.Empty;

    [Required, MaxLength(100)]
    public string LastName { get; set; } = string.Empty;

    [Required, EmailAddress, MaxLength(256)]
    public string Email { get; set; } = string.Empty;

    [Required, RegularExpression(@"^\d{10}$", ErrorMessage = "Phone number must contain only digits and be exactly 10 digits.")]
    public string Phone { get; set; } = string.Empty;
}

public class SetMemberStatusRequest
{
    [Required]
    public MemberStatus Status { get; set; }
}

public class LinkUserRequest
{
    [Required]
    public Guid UserId { get; set; }
}

public record ServiceResult<T>(bool Succeeded, T? Data = default, string? Error = null, int StatusCode = 200)
{
    public static ServiceResult<T> Ok(T data, int statusCode = 200) => new(true, data, null, statusCode);
    public static ServiceResult<T> Fail(string error, int statusCode = 400) => new(false, default, error, statusCode);
}

public interface IMemberService
{
    Task<ServiceResult<MemberResponse>> CreateAsync(CreateMemberRequest request, bool callerCanManageRoles = false, CancellationToken ct = default);
    Task<ServiceResult<MemberResponse>> UpdateAsync(Guid id, UpdateMemberRequest request, CancellationToken ct = default, bool callerCanManageRoles = true);
    Task<ServiceResult<MemberResponse>> SetStatusAsync(Guid id, MemberStatus status, CancellationToken ct = default);
    Task<ServiceResult<MemberResponse>> GetByIdAsync(Guid id, CancellationToken ct = default);
    Task<ServiceResult<PagedResult<MemberResponse>>> SearchAsync(string? search, int page = 1, int pageSize = 20, string? roleFilter = null, bool callerCanManageRoles = false, CancellationToken ct = default, bool includeDeleted = false);
    Task<ServiceResult<MemberResponse>> GetOwnProfileAsync(Guid userId, CancellationToken ct = default);
    Task<ServiceResult<MemberResponse>> UpdateOwnProfileAsync(Guid userId, UpdateOwnProfileRequest request, CancellationToken ct = default);
    Task<ServiceResult<bool>> DeleteOwnProfileAsync(Guid userId, CancellationToken ct = default);
    Task<ServiceResult<MemberResponse>> LinkUserAsync(Guid memberId, Guid userId, CancellationToken ct = default);
    Task<ServiceResult<bool>> DeleteAsync(Guid memberId, CancellationToken ct = default, bool callerCanManageRoles = true);
    Task<ServiceResult<bool>> DeleteCompletelyAsync(Guid memberId, CancellationToken ct = default, bool callerCanManageRoles = true);
    Task<bool> IsEligibleToBorrowAsync(Guid memberId, CancellationToken ct = default);
}
