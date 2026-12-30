using LibraryManagement.Core.Entities;
using LibraryManagement.Core.Enums;
using LibraryManagement.Core.Interfaces;
using LibraryManagement.Repository.Data;
using LibraryManagement.Service.Interfaces;
using LibraryManagement.Service.Options;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace LibraryManagement.Service.Services;

public class FineService(
    LibraryDbContext db,
    ITenantContext tenantContext,
    IOptions<FinePolicyOptions> fineOptions) : IFineService
{
    private readonly FinePolicyOptions _options = fineOptions.Value;

    public async Task<Fine?> CalculateOverdueFineAsync(Loan loan, int gracePeriodDays, decimal? dailyOverdueRate = null, CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is not Guid tenantId) return null;

        var returnedDate = (loan.ReturnedOnUtc ?? DateTime.UtcNow).Date;
        var cutoffDate = loan.DueOnUtc.Date.AddDays(gracePeriodDays);
        var overdueDays = (returnedDate - cutoffDate).Days;
        if (overdueDays <= 0) return null;

        var effectiveRate = dailyOverdueRate
            ?? await db.CirculationPolicies.AsNoTracking().Select(p => (decimal?)p.DailyOverdueRate).FirstOrDefaultAsync(ct)
            ?? _options.DailyOverdueRate;
        var rawAmount = overdueDays * effectiveRate;
        var cappedAmount = Math.Min(rawAmount, _options.MaxFinePerItem);
        if (cappedAmount <= 0) return null;

        var fine = new Fine
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            MemberId = loan.MemberId,
            BorrowId = loan.Id,
            Amount = Math.Round(cappedAmount, 2),
            Currency = _options.Currency,
            Reason = FineReason.Overdue,
            Status = FineStatus.Unpaid,
            PaidAmount = 0m,
            Notes = $"Overdue by {overdueDays} day(s).",
            CreatedOnUtc = DateTime.UtcNow,
            RowVersion = Guid.NewGuid().ToByteArray()
        };

        await db.Fines.AddAsync(fine, ct);
        return fine;
    }

    public Task<ServiceResult<FineResponse>> CreateLostFineAsync(CreateOtherFineRequest request, CancellationToken ct = default) =>
        CreateManualFineAsync(request, FineReason.Lost, ct);

    public Task<ServiceResult<FineResponse>> CreateDamagedFineAsync(CreateOtherFineRequest request, CancellationToken ct = default) =>
        CreateManualFineAsync(request, FineReason.Damaged, ct);

    public async Task<ServiceResult<FineResponse>> RecordPaymentAsync(
        Guid fineId,
        RecordPaymentRequest request,
        CancellationToken ct = default)
    {
        // TODO (Module 8 / Online): support online payment gateway webhook in addition to desk cash payment
        var fine = await db.Fines.Include(f => f.Member).FirstOrDefaultAsync(f => f.Id == fineId, ct);
        if (fine is null)
        {
            return ServiceResult<FineResponse>.Fail("Fine not found.", 404);
        }

        if (fine.Status is FineStatus.Paid or FineStatus.Waived)
        {
            return ServiceResult<FineResponse>.Fail($"Fine is already {fine.Status}.", 409);
        }

        var remaining = fine.Amount - fine.PaidAmount;
        var payAmount = Math.Round(request.Amount, 2);
        if (payAmount > remaining)
        {
            return ServiceResult<FineResponse>.Fail($"Payment ({payAmount:F2}) exceeds remaining balance ({remaining:F2}).", 422);
        }

        fine.PaidAmount += payAmount;
        fine.RowVersion = Guid.NewGuid().ToByteArray();

        if (fine.PaidAmount >= fine.Amount)
        {
            fine.Status = FineStatus.Paid;
            fine.ResolvedOnUtc = DateTime.UtcNow;
        }
        else
        {
            fine.Status = FineStatus.PartiallyPaid;
        }

        await db.SaveChangesAsync(ct);
        return ServiceResult<FineResponse>.Ok(ToResponse(fine));
    }

    public async Task<ServiceResult<FineResponse>> WaiveAsync(
        Guid fineId,
        WaiveFineRequest request,
        Guid resolvedByUserId,
        CancellationToken ct = default)
    {
        var fine = await db.Fines.Include(f => f.Member).FirstOrDefaultAsync(f => f.Id == fineId, ct);
        if (fine is null)
        {
            return ServiceResult<FineResponse>.Fail("Fine not found.", 404);
        }

        if (fine.Status is FineStatus.Paid or FineStatus.Waived)
        {
            return ServiceResult<FineResponse>.Fail($"Fine is already {fine.Status}.", 409);
        }

        fine.Status = FineStatus.Waived;
        fine.ResolvedOnUtc = DateTime.UtcNow;
        fine.ResolvedByUserId = resolvedByUserId;
        fine.WaiverReason = request.Reason.Trim();
        fine.RowVersion = Guid.NewGuid().ToByteArray();

        // TODO (Module 8 / E17): payment reversal / refund support if required later

        await db.SaveChangesAsync(ct);
        return ServiceResult<FineResponse>.Ok(ToResponse(fine));
    }

    public async Task<ServiceResult<PagedResult<FineResponse>>> GetFinesForMemberAsync(
        Guid memberId,
        int page = 1,
        int pageSize = 20,
        CancellationToken ct = default)
    {
        var exists = await db.Members.AsNoTracking().AnyAsync(m => m.Id == memberId, ct);
        if (!exists)
        {
            return ServiceResult<PagedResult<FineResponse>>.Fail("Member not found.", 404);
        }

        return await SearchAsync(memberId, null, page, pageSize, ct);
    }

    public async Task<ServiceResult<PagedResult<FineResponse>>> SearchAsync(
        Guid? memberId,
        FineStatus? status,
        int page = 1,
        int pageSize = 20,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = db.Fines.AsNoTracking();
        if (memberId.HasValue) query = query.Where(f => f.MemberId == memberId.Value);
        if (status.HasValue) query = query.Where(f => f.Status == status.Value);

        var totalCount = await query.CountAsync(ct);
        var items = await query
            .OrderByDescending(f => f.CreatedOnUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(f => new FineResponse(
                f.Id,
                f.MemberId,
                f.Member != null ? (f.Member.FirstName + " " + f.Member.LastName).Trim() : string.Empty,
                f.BorrowId,
                f.Amount,
                f.PaidAmount,
                f.Amount - f.PaidAmount,
                f.Currency,
                f.Reason,
                f.Status,
                f.Notes,
                f.CreatedOnUtc,
                f.ResolvedOnUtc,
                f.ResolvedByUserId,
                f.WaiverReason))
            .ToListAsync(ct);

        return ServiceResult<PagedResult<FineResponse>>.Ok(new PagedResult<FineResponse>(items, totalCount, page, pageSize));
    }

    public async Task<ServiceResult<PagedResult<FineResponse>>> SearchForCallerAsync(
        Guid? memberId,
        FineStatus? status,
        Guid? callerUserId,
        bool isStaff,
        int page = 1,
        int pageSize = 20,
        CancellationToken ct = default)
    {
        if (!isStaff)
        {
            if (!callerUserId.HasValue)
            {
                return ServiceResult<PagedResult<FineResponse>>.Fail("Unauthorized.", 401);
            }

            var ownMemberId = await db.Members
                .AsNoTracking()
                .Where(m => m.UserId == callerUserId.Value)
                .Select(m => (Guid?)m.Id)
                .FirstOrDefaultAsync(ct);

            if (!ownMemberId.HasValue)
            {
                return ServiceResult<PagedResult<FineResponse>>.Ok(new PagedResult<FineResponse>([], 0, page, pageSize));
            }

            memberId = ownMemberId.Value;
        }

        return await SearchAsync(memberId, status, page, pageSize, ct);
    }

    public async Task<ServiceResult<PagedResult<FineResponse>>> GetFinesForMemberCallerAsync(
        Guid memberId,
        Guid? callerUserId,
        bool isStaff,
        int page = 1,
        int pageSize = 20,
        CancellationToken ct = default)
    {
        if (!isStaff)
        {
            if (!callerUserId.HasValue)
            {
                return ServiceResult<PagedResult<FineResponse>>.Fail("Unauthorized.", 401);
            }

            var ownMemberId = await db.Members
                .AsNoTracking()
                .Where(m => m.UserId == callerUserId.Value)
                .Select(m => (Guid?)m.Id)
                .FirstOrDefaultAsync(ct);

            if (!ownMemberId.HasValue || ownMemberId.Value != memberId)
            {
                return ServiceResult<PagedResult<FineResponse>>.Fail("Forbidden.", 403);
            }
        }

        return await GetFinesForMemberAsync(memberId, page, pageSize, ct);
    }

    public async Task<decimal> GetUnpaidBalanceAsync(Guid memberId, CancellationToken ct = default)
    {
        return await db.Fines
            .AsNoTracking()
            .Where(f => f.MemberId == memberId && (f.Status == FineStatus.Unpaid || f.Status == FineStatus.PartiallyPaid))
            .SumAsync(f => f.Amount - f.PaidAmount, ct);
    }

    private async Task<ServiceResult<FineResponse>> CreateManualFineAsync(
        CreateOtherFineRequest request,
        FineReason reason,
        CancellationToken ct)
    {
        if (tenantContext.CurrentTenantId is not Guid tenantId)
        {
            return ServiceResult<FineResponse>.Fail("Tenant context is missing.", 400);
        }

        var member = await db.Members.AsNoTracking().FirstOrDefaultAsync(m => m.Id == request.MemberId, ct);
        if (member is null)
        {
            return ServiceResult<FineResponse>.Fail("Member not found.", 404);
        }

        var fine = new Fine
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            MemberId = member.Id,
            BorrowId = request.BorrowId,
            Amount = Math.Round(request.Amount, 2),
            Currency = _options.Currency,
            Reason = reason,
            Status = FineStatus.Unpaid,
            PaidAmount = 0m,
            Notes = request.Notes?.Trim(),
            CreatedOnUtc = DateTime.UtcNow,
            RowVersion = Guid.NewGuid().ToByteArray()
        };

        db.Fines.Add(fine);
        await db.SaveChangesAsync(ct);

        return ServiceResult<FineResponse>.Ok(new FineResponse(
            fine.Id, fine.MemberId, $"{member.FirstName} {member.LastName}".Trim(),
            fine.BorrowId, fine.Amount, fine.PaidAmount, fine.Amount,
            fine.Currency, fine.Reason, fine.Status, fine.Notes,
            fine.CreatedOnUtc, fine.ResolvedOnUtc, fine.ResolvedByUserId, fine.WaiverReason), 201);
    }

    private static FineResponse ToResponse(Fine f) => new(
        f.Id,
        f.MemberId,
        f.Member is not null ? $"{f.Member.FirstName} {f.Member.LastName}".Trim() : string.Empty,
        f.BorrowId,
        f.Amount,
        f.PaidAmount,
        f.Amount - f.PaidAmount,
        f.Currency,
        f.Reason,
        f.Status,
        f.Notes,
        f.CreatedOnUtc,
        f.ResolvedOnUtc,
        f.ResolvedByUserId,
        f.WaiverReason);
}
