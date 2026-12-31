using System.ComponentModel.DataAnnotations;
using LibraryManagement.Core.Enums;

namespace LibraryManagement.Service.Interfaces;

public static class BookCategories
{
    public static readonly string[] All =
    [
        "Fiction",
        "Non-Fiction",
        "Science",
        "Technology",
        "History",
        "Biography",
        "Philosophy",
        "Arts",
        "Children",
        "Reference"
    ];
}

public record BookResponse(
    Guid Id,
    string Title,
    string Author,
    string Isbn,
    string Publisher,
    int PublicationYear,
    string Category,
    string Description,
    bool HasCover,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);

public record BookDetailResponse(
    Guid Id,
    string Title,
    string Author,
    string Isbn,
    string Publisher,
    int PublicationYear,
    string Category,
    string Description,
    bool HasCover,
    int TotalCopies,
    int AvailableCopies,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);

public record BookCopyResponse(
    Guid Id,
    Guid BookId,
    string Barcode,
    CopyStatus Status,
    string Location,
    DateTime AcquiredOnUtc,
    byte[] RowVersion);

public class CreateBookRequest
{
    [Required, MaxLength(300)]
    public string Title { get; set; } = string.Empty;

    [Required, MaxLength(200)]
    public string Author { get; set; } = string.Empty;

    [MaxLength(20)]
    public string Isbn { get; set; } = string.Empty;

    [MaxLength(200)]
    public string Publisher { get; set; } = string.Empty;

    [Range(1450, 2100)]
    public int PublicationYear { get; set; } = DateTime.UtcNow.Year;

    [Required, MaxLength(80)]
    public string Category { get; set; } = "Fiction";

    [MaxLength(2000)]
    public string Description { get; set; } = string.Empty;

    [MaxLength(1000)]
    public string? CoverUrl { get; set; }

    [Range(0, 100)]
    public int InitialCopies { get; set; } = 0;

    [MaxLength(120)]
    public string? CopyLocation { get; set; }
}

public class UpdateBookRequest
{
    [Required, MaxLength(300)]
    public string Title { get; set; } = string.Empty;

    [Required, MaxLength(200)]
    public string Author { get; set; } = string.Empty;

    [MaxLength(20)]
    public string Isbn { get; set; } = string.Empty;

    [MaxLength(200)]
    public string Publisher { get; set; } = string.Empty;

    [Range(1450, 2100)]
    public int PublicationYear { get; set; } = DateTime.UtcNow.Year;

    [Required, MaxLength(80)]
    public string Category { get; set; } = "Fiction";

    [MaxLength(2000)]
    public string Description { get; set; } = string.Empty;

    [MaxLength(1000)]
    public string? CoverUrl { get; set; }

    [Range(0, 100)]
    public int InitialCopies { get; set; } = 0;

    [MaxLength(120)]
    public string? CopyLocation { get; set; }
}

public class AddCopyRequest
{
    [Required, MaxLength(64)]
    public string Barcode { get; set; } = string.Empty;

    [MaxLength(120)]
    public string Location { get; set; } = string.Empty;
}

public class UpdateCopyStatusRequest
{
    [Required]
    public CopyStatus Status { get; set; }

    public byte[]? RowVersion { get; set; }
}

public class AddCopiesBatchRequest
{
    [Range(1, 100)]
    public int Count { get; set; } = 1;

    [MaxLength(120)]
    public string? Location { get; set; }
}

public class DeleteCopiesBatchRequest
{
    [Required, MinLength(1)]
    public List<Guid> CopyIds { get; set; } = [];
}

public interface IBookService
{
    Task<ServiceResult<BookResponse>> CreateAsync(CreateBookRequest request, CancellationToken ct = default);
    Task<ServiceResult<BookResponse>> UpdateAsync(Guid id, UpdateBookRequest request, CancellationToken ct = default);
    Task<ServiceResult<bool>> DeleteAsync(Guid id, CancellationToken ct = default);
    Task<ServiceResult<BookDetailResponse>> GetByIdAsync(Guid id, CancellationToken ct = default);
    Task<ServiceResult<PagedResult<BookResponse>>> SearchAsync(string? search, string? category, int page = 1, int pageSize = 20, CancellationToken ct = default);
    Task<ServiceResult<BookCopyResponse>> AddCopyAsync(Guid bookId, AddCopyRequest request, CancellationToken ct = default);
    Task<ServiceResult<BookCopyResponse>> UpdateCopyStatusAsync(Guid copyId, UpdateCopyStatusRequest request, CancellationToken ct = default);
    Task<ServiceResult<IReadOnlyList<BookCopyResponse>>> GetCopiesAsync(Guid bookId, CancellationToken ct = default);
    Task<ServiceResult<BookResponse>> UploadCoverAsync(Guid bookId, Stream content, string contentType, long length, CancellationToken ct = default);
    Task<ServiceResult<(string FullPath, string ContentType)>> GetCoverFileAsync(Guid bookId, CancellationToken ct = default);
    Task<ServiceResult<IReadOnlyList<BookCopyResponse>>> AddCopiesBatchAsync(Guid bookId, AddCopiesBatchRequest request, CancellationToken ct = default);
    Task<ServiceResult<int>> DeleteCopiesBatchAsync(Guid bookId, IReadOnlyCollection<Guid> copyIds, CancellationToken ct = default);
}