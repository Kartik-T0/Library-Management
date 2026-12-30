namespace LibraryManagement.Service.Interfaces;

public record DashboardCountsResponse(
    int TotalBooks,
    int TotalCopies,
    int CopiesOnLoan,
    int OverdueBorrows,
    int TotalMembers,
    int UnpaidFinesCount,
    decimal UnpaidFinesTotalAmount);

public interface IDashboardService
{
    Task<ServiceResult<DashboardCountsResponse>> GetCountsAsync(bool includeStaffMetrics = true, CancellationToken ct = default);
}
