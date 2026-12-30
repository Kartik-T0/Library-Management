namespace LibraryManagement.Service.Interfaces;

public record MonthlyCountRow(
    int Year,
    int Month,
    string Label,
    int Count);

public record MostBorrowedTitleRow(
    Guid BookId,
    string Title,
    string Author,
    string Isbn,
    string Category,
    int BorrowCount);

public record OverdueByMemberRow(
    Guid MemberId,
    string MembershipId,
    string MemberName,
    string Email,
    int OverdueCount,
    DateTime EarliestDueOnUtc);

public record FinesCollectedMonthRow(
    int Year,
    int Month,
    string Label,
    int FineCount,
    decimal TotalAmount);

public interface IReportService
{
    Task<ServiceResult<IReadOnlyList<MonthlyCountRow>>> GetBorrowsPerMonthAsync(
        DateOnly? from,
        DateOnly? to,
        string? category,
        CancellationToken ct = default);

    Task<ServiceResult<IReadOnlyList<MostBorrowedTitleRow>>> GetMostBorrowedTitlesAsync(
        string? period,
        DateOnly? from,
        DateOnly? to,
        string? category,
        int limit = 10,
        CancellationToken ct = default);

    Task<ServiceResult<IReadOnlyList<OverdueByMemberRow>>> GetOverdueByMemberAsync(
        CancellationToken ct = default);

    Task<ServiceResult<IReadOnlyList<FinesCollectedMonthRow>>> GetFinesCollectedPerMonthAsync(
        DateOnly? from,
        DateOnly? to,
        CancellationToken ct = default);

    Task<ServiceResult<IReadOnlyList<MonthlyCountRow>>> GetNewMembersPerMonthAsync(
        DateOnly? from,
        DateOnly? to,
        CancellationToken ct = default);

    byte[] FormatMonthlyCountCsv(IReadOnlyList<MonthlyCountRow> rows);
    byte[] FormatMostBorrowedCsv(IReadOnlyList<MostBorrowedTitleRow> rows);
    byte[] FormatOverdueByMemberCsv(IReadOnlyList<OverdueByMemberRow> rows);
    byte[] FormatFinesCollectedCsv(IReadOnlyList<FinesCollectedMonthRow> rows);
}
