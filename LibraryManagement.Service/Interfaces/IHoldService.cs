using System.ComponentModel.DataAnnotations;
using LibraryManagement.Core.Entities;
using LibraryManagement.Core.Enums;

namespace LibraryManagement.Service.Interfaces;

public record HoldResponse(
    Guid Id,
    Guid BookId,
    string BookTitle,
    Guid MemberId,
    string MemberName,
    DateTime PlacedOnUtc,
    HoldStatus Status,
    int? QueuePosition,
    Guid? AssignedBookCopyId,
    string? AssignedBarcode,
    DateTime? ReadyOnUtc,
    DateTime? ExpiresOnUtc);

public class PlaceHoldRequest
{
    [Required]
    public Guid BookId { get; set; }

    public Guid? MemberId { get; set; }
}

public interface IHoldService
{
    Task<ServiceResult<HoldResponse>> PlaceAsync(PlaceHoldRequest request, Guid? currentUserId, bool isStaff, CancellationToken ct = default);
    Task<ServiceResult<HoldResponse>> CancelAsync(Guid holdId, Guid? currentUserId, bool isStaff, CancellationToken ct = default);
    Task<ServiceResult<PagedResult<HoldResponse>>> SearchAsync(Guid? memberId, HoldStatus? status, int page = 1, int pageSize = 20, CancellationToken ct = default);
    Task<ServiceResult<PagedResult<HoldResponse>>> SearchForCallerAsync(Guid? memberId, HoldStatus? status, Guid? currentUserId, bool isStaff, int page = 1, int pageSize = 20, CancellationToken ct = default);
    Task<ServiceResult<PagedResult<HoldResponse>>> GetHoldsForMemberAsync(Guid memberId, int page = 1, int pageSize = 20, CancellationToken ct = default);
    Task<ServiceResult<IReadOnlyList<HoldResponse>>> GetQueueForBookAsync(Guid bookId, CancellationToken ct = default);
    Task<bool> AssignReturnedCopyAsync(BookCopy copy, CancellationToken ct = default);
    Task<int> ExpireOverdueHoldsAsync(CancellationToken ct = default);
}
