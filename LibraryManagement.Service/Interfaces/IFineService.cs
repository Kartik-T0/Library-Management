using System.ComponentModel.DataAnnotations;
using LibraryManagement.Core.Entities;
using LibraryManagement.Core.Enums;

namespace LibraryManagement.Service.Interfaces;

public record FineResponse(
    Guid Id,
    Guid MemberId,
    string MemberName,
    Guid? BorrowId,
    decimal Amount,
    decimal PaidAmount,
    decimal BalanceRemaining,
    string Currency,
    FineReason Reason,
    FineStatus Status,
    string? Notes,
    DateTime CreatedOnUtc,
    DateTime? ResolvedOnUtc,
    Guid? ResolvedByUserId,
    string? WaiverReason);

public class CreateOtherFineRequest
{
    [Required]
    public Guid MemberId { get; set; }

    public Guid? BorrowId { get; set; }

    [Range(0.01, 100000)]
    public decimal Amount { get; set; }

    [MaxLength(500)]
    public string? Notes { get; set; }
}

public class RecordPaymentRequest
{
    [Range(0.01, 100000)]
    public decimal Amount { get; set; }
}

public class WaiveFineRequest
{
    [Required, MinLength(3), MaxLength(500)]
    public string Reason { get; set; } = string.Empty;
}

public interface IFineService
{
    Task<Fine?> CalculateOverdueFineAsync(Loan loan, int gracePeriodDays, decimal? dailyOverdueRate = null, CancellationToken ct = default);
    Task<ServiceResult<FineResponse>> CreateLostFineAsync(CreateOtherFineRequest request, CancellationToken ct = default);
    Task<ServiceResult<FineResponse>> CreateDamagedFineAsync(CreateOtherFineRequest request, CancellationToken ct = default);
    Task<ServiceResult<FineResponse>> RecordPaymentAsync(Guid fineId, RecordPaymentRequest request, CancellationToken ct = default);
    Task<ServiceResult<FineResponse>> WaiveAsync(Guid fineId, WaiveFineRequest request, Guid resolvedByUserId, CancellationToken ct = default);
    Task<ServiceResult<PagedResult<FineResponse>>> GetFinesForMemberAsync(Guid memberId, int page = 1, int pageSize = 20, CancellationToken ct = default);
    Task<ServiceResult<PagedResult<FineResponse>>> GetFinesForMemberCallerAsync(Guid memberId, Guid? callerUserId, bool isStaff, int page = 1, int pageSize = 20, CancellationToken ct = default);
    Task<ServiceResult<PagedResult<FineResponse>>> SearchAsync(Guid? memberId, FineStatus? status, int page = 1, int pageSize = 20, CancellationToken ct = default);
    Task<ServiceResult<PagedResult<FineResponse>>> SearchForCallerAsync(Guid? memberId, FineStatus? status, Guid? callerUserId, bool isStaff, int page = 1, int pageSize = 20, CancellationToken ct = default);
    Task<decimal> GetUnpaidBalanceAsync(Guid memberId, CancellationToken ct = default);
}
