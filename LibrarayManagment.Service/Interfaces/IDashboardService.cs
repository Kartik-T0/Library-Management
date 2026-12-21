namespace LibrarayManagment.Service.Interfaces;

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
    Task<ServiceResult<DashboardCountsResponse>> GetCountsAsync(CancellationToken ct = default);
}
