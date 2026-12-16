using LibrarayManagment.Core.Entities;
using LibrarayManagment.Core.Enums;
using LibrarayManagment.Core.Interfaces;
using LibrarayManagment.Repository.Data;
using LibrarayManagment.Service.Interfaces;
using LibrarayManagment.Service.Options;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Npgsql;

namespace LibrarayManagment.Service.Services;

public class CirculationService(
    LibraryDbContext db,
    ITenantContext tenantContext,
    IMemberService memberService,
    IHoldService holdService,
    IFineService fineService,
    IOptions<LoanPolicyOptions> defaultOptions,
    IOptions<FinePolicyOptions> fineOptions) : ICirculationService
{
    private readonly LoanPolicyOptions _defaults = defaultOptions.Value;
    private readonly FinePolicyOptions _fineOptions = fineOptions.Value;

    public async Task<ServiceResult<CirculationPolicyDto>> GetPolicyAsync(CancellationToken ct = default)
    {
        var policy = await GetEffectivePolicyAsync(ct);
        return ServiceResult<CirculationPolicyDto>.Ok(ToPolicyDto(policy));
    }

    public async Task<ServiceResult<CirculationPolicyDto>> UpdatePolicyAsync(
        UpdateCirculationPolicyRequest request,
        CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is not Guid tenantId)
        {
            return ServiceResult<CirculationPolicyDto>.Fail("Tenant context is missing.", 400);
        }

        var policy = await db.CirculationPolicies.FirstOrDefaultAsync(ct);
        if (policy is null)
        {
            policy = new CirculationPolicy { Id = Guid.NewGuid(), TenantId = tenantId };
            db.CirculationPolicies.Add(policy);
        }

        policy.LoanPeriodDays = request.LoanPeriodDays;
        policy.SkipWeekends = request.SkipWeekends;
        policy.MaxItemsPerMember = request.MaxItemsPerMember;
        policy.MaxRenewals = request.MaxRenewals;
        policy.AllowRenewalWhenOverdue = request.AllowRenewalWhenOverdue;
        policy.BlockRenewalWhenHeld = request.BlockRenewalWhenHeld;
        policy.GracePeriodDays = request.GracePeriodDays;
        policy.FineBlockThreshold = request.FineBlockThreshold;
        policy.UpdatedAtUtc = DateTime.UtcNow;

        await db.SaveChangesAsync(ct);
        return ServiceResult<CirculationPolicyDto>.Ok(ToPolicyDto(policy));
    }

    public async Task<ServiceResult<LoanResponse>> IssueAsync(IssueLoanRequest request, CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is not Guid tenantId)
        {
            return ServiceResult<LoanResponse>.Fail("Tenant context is missing.", 400);
        }

        var member = await db.Members.AsNoTracking().FirstOrDefaultAsync(m => m.Id == request.MemberId, ct);
        if (member is null)
        {
            return ServiceResult<LoanResponse>.Fail("Member not found.", 404);
        }

        if (!await memberService.IsEligibleToBorrowAsync(member.Id, ct))
        {
            return ServiceResult<LoanResponse>.Fail("Member is not eligible to borrow (suspended, expired, deactivated, or has unpaid fines).", 422);
        }

        var policy = await GetEffectivePolicyAsync(ct);
        var openLoanCount = await db.Loans.CountAsync(l => l.MemberId == member.Id && l.Status == LoanStatus.Open, ct);
        if (openLoanCount >= policy.MaxItemsPerMember)
        {
            return ServiceResult<LoanResponse>.Fail($"Member has reached the borrowing limit of {policy.MaxItemsPerMember} active borrows.", 422);
        }

        var copy = await db.BookCopies
            .Include(c => c.Book)
            .FirstOrDefaultAsync(c => c.Id == request.BookCopyId, ct);
        if (copy is null)
        {
            return ServiceResult<LoanResponse>.Fail("Book copy not found.", 404);
        }

        if (copy.Status == CopyStatus.OnHold)
        {
            var readyHold = await db.Holds.FirstOrDefaultAsync(
                h => h.AssignedBookCopyId == copy.Id && h.MemberId == member.Id && h.Status == HoldStatus.ReadyForPickup, ct);
            if (readyHold is null)
            {
                return ServiceResult<LoanResponse>.Fail("Copy is reserved on hold for another member.", 409);
            }

            readyHold.Status = HoldStatus.Fulfilled;
            readyHold.RowVersion = Guid.NewGuid().ToByteArray();
        }
        else if (copy.Status != CopyStatus.Available)
        {
            return ServiceResult<LoanResponse>.Fail($"Copy is currently '{copy.Status}' and cannot be issued.", 409);
        }

        var now = DateTime.UtcNow;
        var loan = new Loan
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            BookCopyId = copy.Id,
            MemberId = member.Id,
            IssuedOnUtc = now,
            DueOnUtc = CalculateDueDate(now, policy.LoanPeriodDays, policy.SkipWeekends),
            RenewalCount = 0,
            Status = LoanStatus.Open,
            RowVersion = Guid.NewGuid().ToByteArray(),
            CreatedAtUtc = now
        };

        copy.Status = CopyStatus.OnLoan;
        copy.RowVersion = Guid.NewGuid().ToByteArray();

        db.Loans.Add(loan);
        try
        {
            await db.SaveChangesAsync(ct);
            return ServiceResult<LoanResponse>.Ok(new LoanResponse(
                loan.Id,
                copy.Id,
                copy.Barcode,
                copy.Book?.Title ?? string.Empty,
                member.Id,
                $"{member.FirstName} {member.LastName}".Trim(),
                loan.IssuedOnUtc,
                loan.DueOnUtc,
                loan.ReturnedOnUtc,
                loan.RenewalCount,
                loan.Status), 201);
        }
        catch (DbUpdateConcurrencyException)
        {
            return ServiceResult<LoanResponse>.Fail("This copy was just issued by another request.", 409);
        }
        catch (DbUpdateException ex) when (IsUniqueViolation(ex))
        {
            return ServiceResult<LoanResponse>.Fail("This copy is already borrowed.", 409);
        }
    }

    public async Task<ServiceResult<LoanResponse>> ReturnAsync(Guid loanId, CancellationToken ct = default)
    {
        var loan = await db.Loans
            .Include(l => l.BookCopy!).ThenInclude(c => c.Book)
            .Include(l => l.Member)
            .FirstOrDefaultAsync(l => l.Id == loanId, ct);

        if (loan is null)
        {
            return ServiceResult<LoanResponse>.Fail("Borrow record not found.", 404);
        }

        if (loan.Status != LoanStatus.Open)
        {
            return ServiceResult<LoanResponse>.Fail("Book has already been returned.", 409);
        }

        var now = DateTime.UtcNow;
        loan.Status = LoanStatus.Returned;
        loan.ReturnedOnUtc = now;
        loan.RowVersion = Guid.NewGuid().ToByteArray();

        if (loan.BookCopy is not null)
        {
            var assignedToHold = await holdService.AssignReturnedCopyAsync(loan.BookCopy, ct);
            if (!assignedToHold)
            {
                loan.BookCopy.Status = CopyStatus.Available;
                loan.BookCopy.RowVersion = Guid.NewGuid().ToByteArray();
            }
        }

        var policy = await GetEffectivePolicyAsync(ct);
        await fineService.CalculateOverdueFineAsync(loan, policy.GracePeriodDays, ct);

        try
        {
            await db.SaveChangesAsync(ct);
            return ServiceResult<LoanResponse>.Ok(ToLoanResponse(loan));
        }
        catch (DbUpdateConcurrencyException)
        {
            return ServiceResult<LoanResponse>.Fail("Borrow record was updated concurrently. Please retry.", 409);
        }
    }

    public async Task<ServiceResult<LoanResponse>> RenewAsync(Guid loanId, CancellationToken ct = default)
    {
        var loan = await db.Loans
            .Include(l => l.BookCopy!).ThenInclude(c => c.Book)
            .Include(l => l.Member)
            .FirstOrDefaultAsync(l => l.Id == loanId, ct);

        if (loan is null)
        {
            return ServiceResult<LoanResponse>.Fail("Borrow record not found.", 404);
        }

        if (loan.Status != LoanStatus.Open)
        {
            return ServiceResult<LoanResponse>.Fail("Only active borrows can be renewed.", 409);
        }

        if (!await memberService.IsEligibleToBorrowAsync(loan.MemberId, ct))
        {
            return ServiceResult<LoanResponse>.Fail("Member is not eligible to renew borrows.", 422);
        }

        var policy = await GetEffectivePolicyAsync(ct);
        if (policy.MaxRenewals <= 0 || loan.RenewalCount >= policy.MaxRenewals)
        {
            return ServiceResult<LoanResponse>.Fail($"Maximum renewal limit ({policy.MaxRenewals}) reached.", 422);
        }

        var now = DateTime.UtcNow;
        var overdueCutoff = loan.DueOnUtc.AddDays(policy.GracePeriodDays);
        if (!policy.AllowRenewalWhenOverdue && now > overdueCutoff)
        {
            return ServiceResult<LoanResponse>.Fail("Overdue borrows cannot be renewed under current policy.", 422);
        }

        if (policy.BlockRenewalWhenHeld && loan.BookCopy is not null)
        {
            var hasActiveHold = await db.Holds.AnyAsync(
                h => h.BookId == loan.BookCopy.BookId && (h.Status == HoldStatus.Waiting || h.Status == HoldStatus.ReadyForPickup), ct);
            if (hasActiveHold)
            {
                return ServiceResult<LoanResponse>.Fail("Renewal is blocked because another member has a hold on this title.", 422);
            }
        }

        loan.RenewalCount += 1;
        loan.DueOnUtc = CalculateDueDate(now, policy.LoanPeriodDays, policy.SkipWeekends);
        loan.RowVersion = Guid.NewGuid().ToByteArray();

        await db.SaveChangesAsync(ct);
        return ServiceResult<LoanResponse>.Ok(ToLoanResponse(loan));
    }

    public async Task<ServiceResult<PagedResult<LoanResponse>>> SearchAsync(
        Guid? memberId,
        LoanStatus? status,
        int page = 1,
        int pageSize = 20,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = db.Loans.AsNoTracking();
        if (memberId.HasValue) query = query.Where(l => l.MemberId == memberId.Value);
        if (status.HasValue) query = query.Where(l => l.Status == status.Value);

        var totalCount = await query.CountAsync(ct);
        var items = await query
            .OrderByDescending(l => l.IssuedOnUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(l => new LoanResponse(
                l.Id,
                l.BookCopyId,
                l.BookCopy != null ? l.BookCopy.Barcode : string.Empty,
                l.BookCopy != null && l.BookCopy.Book != null ? l.BookCopy.Book.Title : string.Empty,
                l.MemberId,
                l.Member != null ? (l.Member.FirstName + " " + l.Member.LastName).Trim() : string.Empty,
                l.IssuedOnUtc,
                l.DueOnUtc,
                l.ReturnedOnUtc,
                l.RenewalCount,
                l.Status))
            .ToListAsync(ct);

        return ServiceResult<PagedResult<LoanResponse>>.Ok(new PagedResult<LoanResponse>(items, totalCount, page, pageSize));
    }

    public async Task<ServiceResult<PagedResult<LoanResponse>>> GetOverdueAsync(
        int page = 1,
        int pageSize = 20,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var policy = await GetEffectivePolicyAsync(ct);
        var cutoff = DateTime.UtcNow.AddDays(-policy.GracePeriodDays);

        var query = db.Loans
            .AsNoTracking()
            .Where(l => l.Status == LoanStatus.Open && l.DueOnUtc < cutoff);

        var totalCount = await query.CountAsync(ct);
        var items = await query
            .OrderBy(l => l.DueOnUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(l => new LoanResponse(
                l.Id,
                l.BookCopyId,
                l.BookCopy != null ? l.BookCopy.Barcode : string.Empty,
                l.BookCopy != null && l.BookCopy.Book != null ? l.BookCopy.Book.Title : string.Empty,
                l.MemberId,
                l.Member != null ? (l.Member.FirstName + " " + l.Member.LastName).Trim() : string.Empty,
                l.IssuedOnUtc,
                l.DueOnUtc,
                l.ReturnedOnUtc,
                l.RenewalCount,
                l.Status))
            .ToListAsync(ct);

        return ServiceResult<PagedResult<LoanResponse>>.Ok(new PagedResult<LoanResponse>(items, totalCount, page, pageSize));
    }

    public async Task<ServiceResult<PagedResult<LoanResponse>>> GetLoansForMemberAsync(
        Guid memberId,
        int page = 1,
        int pageSize = 20,
        CancellationToken ct = default)
    {
        var exists = await db.Members.AsNoTracking().AnyAsync(m => m.Id == memberId, ct);
        if (!exists)
        {
            return ServiceResult<PagedResult<LoanResponse>>.Fail("Member not found.", 404);
        }

        return await SearchAsync(memberId, null, page, pageSize, ct);
    }

    private async Task<CirculationPolicy> GetEffectivePolicyAsync(CancellationToken ct)
    {
        var existing = await db.CirculationPolicies.AsNoTracking().FirstOrDefaultAsync(ct);
        if (existing is not null) return existing;

        return new CirculationPolicy
        {
            LoanPeriodDays = _defaults.LoanPeriodDays,
            SkipWeekends = _defaults.SkipWeekends,
            MaxItemsPerMember = _defaults.MaxItemsPerMember,
            MaxRenewals = _defaults.MaxRenewals,
            AllowRenewalWhenOverdue = _defaults.AllowRenewalWhenOverdue,
            BlockRenewalWhenHeld = _defaults.BlockRenewalWhenHeld,
            GracePeriodDays = _defaults.GracePeriodDays,
            FineBlockThreshold = _defaults.FineBlockThreshold
        };
    }

    private static DateTime CalculateDueDate(DateTime fromUtc, int loanDays, bool skipWeekends)
    {
        if (!skipWeekends) return fromUtc.AddDays(loanDays);

        var current = fromUtc;
        var added = 0;
        while (added < loanDays)
        {
            current = current.AddDays(1);
            if (current.DayOfWeek is not (DayOfWeek.Saturday or DayOfWeek.Sunday))
            {
                added++;
            }
        }
        return current;
    }

    private static bool IsUniqueViolation(DbUpdateException ex) =>
        ex.InnerException is PostgresException pg && pg.SqlState == PostgresErrorCodes.UniqueViolation;

    private static CirculationPolicyDto ToPolicyDto(CirculationPolicy p) => new(
        p.LoanPeriodDays,
        p.SkipWeekends,
        p.MaxItemsPerMember,
        p.MaxRenewals,
        p.AllowRenewalWhenOverdue,
        p.BlockRenewalWhenHeld,
        p.GracePeriodDays,
        p.FineBlockThreshold,
        p.UpdatedAtUtc == default ? null : p.UpdatedAtUtc);

    private LoanResponse ToLoanResponse(Loan l)
    {
        var effectiveDate = (l.ReturnedOnUtc ?? DateTime.UtcNow).Date;
        var overdueDays = Math.Max(0, (effectiveDate - l.DueOnUtc.Date).Days);
        var fineAccumulated = overdueDays > 0
            ? Math.Round(Math.Min(overdueDays * _fineOptions.DailyOverdueRate, _fineOptions.MaxFinePerItem), 2)
            : 0m;

        return new LoanResponse(
            l.Id,
            l.BookCopyId,
            l.BookCopy?.Barcode ?? string.Empty,
            l.BookCopy?.Book?.Title ?? string.Empty,
            l.MemberId,
            l.Member is not null ? $"{l.Member.FirstName} {l.Member.LastName}".Trim() : string.Empty,
            l.IssuedOnUtc,
            l.DueOnUtc,
            l.ReturnedOnUtc,
            l.RenewalCount,
            l.Status,
            overdueDays,
            fineAccumulated,
            _fineOptions.Currency);
    }
}
