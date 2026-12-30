namespace LibraryManagement.Service.Interfaces;

public record IsbnLookupResult(
    string Isbn,
    string Title,
    string Author,
    string Publisher,
    int PublicationYear,
    string Description,
    string? CoverUrl,
    string Source);

public interface IIsbnLookupService
{
    Task<ServiceResult<IsbnLookupResult>> LookupByIsbnAsync(string isbn, CancellationToken ct = default);
    Task<ServiceResult<BookResponse>> CreateBookWithCoverAsync(CreateBookRequest request, CancellationToken ct = default);
}
