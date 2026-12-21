using LibrarayManagment.Core.Enums;
using LibrarayManagment.Core.Interfaces;
using LibrarayManagment.Repository.Data;
using LibrarayManagment.Service.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace LibrarayManagment.Service.Services;

public class DashboardService(
    LibraryDbContext db,
    ITenantContext tenantContext) : IDashboardService
{
    public async Task<ServiceResult<DashboardCountsResponse>> GetCountsAsync(CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is null)
        {
            return ServiceResult<DashboardCountsResponse>.Fail("Tenant context is missing.", 400);
        }

        var nowUtc = DateTime.UtcNow;

        var totalBooks = await db.Books
            .AsNoTracking()
            .CountAsync(ct);

        var totalCopies = await db.BookCopies
            .AsNoTracking()
            .CountAsync(c => c.Status != CopyStatus.Lost, ct);

        var copiesOnLoan = await db.BookCopies
            .AsNoTracking()
            .CountAsync(c => c.Status == CopyStatus.OnLoan, ct);

        var overdueBorrows = await db.Loans
            .AsNoTracking()
            .CountAsync(l => l.Status == LoanStatus.Open && l.DueOnUtc < nowUtc, ct);

        var totalMembers = await db.Members
            .AsNoTracking()
            .CountAsync(ct);

        var unpaidFines = await db.Fines
            .AsNoTracking()
            .Where(f => f.Status == FineStatus.Unpaid || f.Status == FineStatus.PartiallyPaid)
            .GroupBy(_ => 1)
            .Select(g => new
            {
                Count = g.Count(),
                TotalAmount = g.Sum(f => f.Amount - f.PaidAmount)
            })
            .FirstOrDefaultAsync(ct);

        return ServiceResult<DashboardCountsResponse>.Ok(new DashboardCountsResponse(
            TotalBooks: totalBooks,
            TotalCopies: totalCopies,
            CopiesOnLoan: copiesOnLoan,
            OverdueBorrows: overdueBorrows,
            TotalMembers: totalMembers,
            UnpaidFinesCount: unpaidFines?.Count ?? 0,
            UnpaidFinesTotalAmount: unpaidFines?.TotalAmount ?? 0m));
    }
}
