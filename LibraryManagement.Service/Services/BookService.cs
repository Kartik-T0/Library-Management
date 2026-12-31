using LibraryManagement.Core.Entities;
using LibraryManagement.Core.Enums;
using LibraryManagement.Core.Interfaces;
using LibraryManagement.Repository.Data;
using LibraryManagement.Service.Interfaces;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Npgsql;

namespace LibraryManagement.Service.Services;

public class BookService(
    LibraryDbContext db,
    ITenantContext tenantContext,
    IFileStorage fileStorage,
    ILogger<BookService> logger) : IBookService
{
    private const long MaxCoverBytes = 2 * 1024 * 1024;

    public async Task<ServiceResult<BookResponse>> CreateAsync(CreateBookRequest request, CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is not Guid tenantId)
        {
            return ServiceResult<BookResponse>.Fail("Tenant context is missing.", 400);
        }

        // Validation: InitialCopies must be between 0 and 100
        int copyCount = request.InitialCopies;
        if (copyCount < 0 || copyCount > 100)
        {
            return ServiceResult<BookResponse>.Fail("Initial copies must be between 0 and 100.", 400);
        }

        string isbn;
        if (string.IsNullOrWhiteSpace(request.Isbn))
        {
            isbn = $"NA-{Guid.NewGuid().ToString("N")[..10]}";
        }
        else if (!TryNormalizeIsbn(request.Isbn, out isbn))
        {
            return ServiceResult<BookResponse>.Fail("ISBN must contain 10 or 13 digits.", 400);
        }

        if (!TryMatchCategory(request.Category, out var category))
        {
            return ServiceResult<BookResponse>.Fail($"Invalid category. Allowed: {string.Join(", ", BookCategories.All)}", 400);
        }

        var now = DateTime.UtcNow;
        var book = new Book
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            Title = request.Title.Trim(),
            Author = request.Author.Trim(),
            Isbn = isbn,
            Publisher = request.Publisher.Trim(),
            PublicationYear = request.PublicationYear,
            Category = category,
            Description = request.Description.Trim(),
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };

        db.Books.Add(book);

        // If InitialCopies > 0, auto-generate copies with system-assigned barcodes
        if (copyCount > 0)
        {
            var copies = await BuildAutoCopiesAsync(tenantId, book.Id, copyCount, request.CopyLocation, now, ct);
            db.BookCopies.AddRange(copies);
        }

        try
        {
            await db.SaveChangesAsync(ct);
            return ServiceResult<BookResponse>.Ok(ToResponse(book), 201);
        }
        catch (DbUpdateException ex) when (IsUniqueViolation(ex))
        {
            return ServiceResult<BookResponse>.Fail($"A book with ISBN '{isbn}' already exists in this library.", 409);
        }
    }

    public async Task<ServiceResult<bool>> DeleteAsync(Guid id, CancellationToken ct = default)
    {
        var book = await db.Books.FirstOrDefaultAsync(b => b.Id == id && !b.IsDeleted, ct);
        if (book is null)
        {
            return ServiceResult<bool>.Fail("Book not found.", 404);
        }

        var hasActiveLoan = await db.Loans.AnyAsync(l => l.BookCopy.BookId == id && l.ReturnedOnUtc == null, ct);
        if (hasActiveLoan)
        {
            return ServiceResult<bool>.Fail("Cannot delete a book that currently has copies on loan. Return them first.", 409);
        }

        var hasActiveHold = await db.Holds.AnyAsync(
            h => h.BookId == id && (h.Status == HoldStatus.Waiting || h.Status == HoldStatus.ReadyForPickup), ct);
        if (hasActiveHold)
        {
            return ServiceResult<bool>.Fail("Cannot delete a book that has active holds. Cancel the holds first.", 409);
        }

        // Soft-delete the book so historical loans, holds, and fines remain intact.
        book.IsDeleted = true;
        book.DeletedOnUtc = DateTime.UtcNow;
        book.UpdatedAtUtc = DateTime.UtcNow;

        await db.SaveChangesAsync(ct);
        return ServiceResult<bool>.Ok(true);
    }

    public async Task<ServiceResult<BookResponse>> UpdateAsync(Guid id, UpdateBookRequest request, CancellationToken ct = default)
    {
        var book = await db.Books.FirstOrDefaultAsync(b => b.Id == id && !b.IsDeleted, ct);
        if (book is null)
        {
            return ServiceResult<BookResponse>.Fail("Book not found.", 404);
        }

        // Fix ISBN handling: preserve NA- placeholder if current, or keep same ISBN
        string isbn;
        if (string.IsNullOrWhiteSpace(request.Isbn))
        {
            // If current ISBN is the NA- placeholder, keep it; otherwise generate a new NA- placeholder
            if (book.Isbn.StartsWith("NA-", StringComparison.OrdinalIgnoreCase))
            {
                isbn = book.Isbn;
            }
            else
            {
                isbn = $"NA-{Guid.NewGuid().ToString("N")[..10]}";
            }
        }
        else if (string.Equals(request.Isbn.Trim(), book.Isbn, StringComparison.OrdinalIgnoreCase))
        {
            isbn = book.Isbn;
        }
        else if (!TryNormalizeIsbn(request.Isbn, out isbn))
        {
            return ServiceResult<BookResponse>.Fail("ISBN must contain 10 or 13 digits.", 400);
        }

        if (!TryMatchCategory(request.Category, out var category))
        {
            return ServiceResult<BookResponse>.Fail($"Invalid category. Allowed: {string.Join(", ", BookCategories.All)}", 400);
        }

        book.Title = request.Title.Trim();
        book.Author = request.Author.Trim();
        book.Isbn = isbn;
        book.Publisher = request.Publisher.Trim();
        book.PublicationYear = request.PublicationYear;
        book.Category = category;
        book.Description = request.Description.Trim();
        book.UpdatedAtUtc = DateTime.UtcNow;

        try
        {
            await db.SaveChangesAsync(ct);
            return ServiceResult<BookResponse>.Ok(ToResponse(book));
        }
        catch (DbUpdateException ex) when (IsUniqueViolation(ex))
        {
            return ServiceResult<BookResponse>.Fail($"A book with ISBN '{isbn}' already exists in this library.", 409);
        }
    }

    public async Task<ServiceResult<BookDetailResponse>> GetByIdAsync(Guid id, CancellationToken ct = default)
    {
        var book = await db.Books
            .AsNoTracking()
            .Where(b => b.Id == id)
            .Select(b => new BookDetailResponse(
                b.Id,
                b.Title,
                b.Author,
                b.Isbn,
                b.Publisher,
                b.PublicationYear,
                b.Category,
                b.Description,
                b.CoverImagePath != null,
                b.Copies.Count(c => c.Status != CopyStatus.Withdrawn),
                b.Copies.Count(c => c.Status == CopyStatus.Available),
                b.CreatedAtUtc,
                b.UpdatedAtUtc))
            .FirstOrDefaultAsync(ct);

        return book is null
            ? ServiceResult<BookDetailResponse>.Fail("Book not found.", 404)
            : ServiceResult<BookDetailResponse>.Ok(book);
    }

    public async Task<ServiceResult<PagedResult<BookResponse>>> SearchAsync(
        string? search,
        string? category,
        int page = 1,
        int pageSize = 20,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = db.Books.AsNoTracking().Where(b => !b.IsDeleted);

        if (!string.IsNullOrWhiteSpace(category))
        {
            var cat = category.Trim().ToLower();
            query = query.Where(b => b.Category.ToLower() == cat);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            var digits = NormalizeDigits(search);
            query = query.Where(b =>
                b.Title.ToLower().Contains(term) ||
                b.Author.ToLower().Contains(term) ||
                (digits.Length > 0 && b.Isbn.Contains(digits)));
        }

        var totalCount = await query.CountAsync(ct);
        var items = await query
            .OrderByDescending(b => b.CreatedAtUtc)
            .ThenBy(b => b.Title.ToLower())
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(b => new BookResponse(
                b.Id,
                b.Title,
                b.Author,
                b.Isbn,
                b.Publisher,
                b.PublicationYear,
                b.Category,
                b.Description,
                b.CoverImagePath != null,
                b.CreatedAtUtc,
                b.UpdatedAtUtc))
            .ToListAsync(ct);

        return ServiceResult<PagedResult<BookResponse>>.Ok(new PagedResult<BookResponse>(items, totalCount, page, pageSize));
    }

    public async Task<ServiceResult<BookCopyResponse>> AddCopyAsync(Guid bookId, AddCopyRequest request, CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is not Guid tenantId)
        {
            return ServiceResult<BookCopyResponse>.Fail("Tenant context is missing.", 400);
        }

        var bookExists = await db.Books.AnyAsync(b => b.Id == bookId && !b.IsDeleted, ct);
        if (!bookExists)
        {
            return ServiceResult<BookCopyResponse>.Fail("Book not found.", 404);
        }

        var barcode = request.Barcode.Trim();
        var copy = new BookCopy
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            BookId = bookId,
            Barcode = barcode,
            Status = CopyStatus.Available,
            Location = request.Location.Trim(),
            AcquiredOnUtc = DateTime.UtcNow,
            RowVersion = Guid.NewGuid().ToByteArray()
        };

        db.BookCopies.Add(copy);
        try
        {
            await db.SaveChangesAsync(ct);
            return ServiceResult<BookCopyResponse>.Ok(ToCopyResponse(copy), 201);
        }
        catch (DbUpdateException ex) when (IsUniqueViolation(ex))
        {
            return ServiceResult<BookCopyResponse>.Fail($"Barcode '{barcode}' already exists in this library.", 409);
        }
    }

    public async Task<ServiceResult<BookCopyResponse>> UpdateCopyStatusAsync(
        Guid copyId,
        UpdateCopyStatusRequest request,
        CancellationToken ct = default)
    {
        var copy = await db.BookCopies.FirstOrDefaultAsync(c => c.Id == copyId, ct);
        if (copy is null)
        {
            return ServiceResult<BookCopyResponse>.Fail("Copy not found.", 404);
        }

        if (request.RowVersion is { Length: > 0 })
        {
            db.Entry(copy).Property(c => c.RowVersion).OriginalValue = request.RowVersion;
        }

        copy.Status = request.Status;
        copy.RowVersion = Guid.NewGuid().ToByteArray();

        try
        {
            await db.SaveChangesAsync(ct);
            return ServiceResult<BookCopyResponse>.Ok(ToCopyResponse(copy));
        }
        catch (DbUpdateConcurrencyException)
        {
            return ServiceResult<BookCopyResponse>.Fail("The copy was modified concurrently. Refresh and retry.", 409);
        }
    }

    public async Task<ServiceResult<IReadOnlyList<BookCopyResponse>>> GetCopiesAsync(Guid bookId, CancellationToken ct = default)
    {
        var bookExists = await db.Books.AnyAsync(b => b.Id == bookId && !b.IsDeleted, ct);
        if (!bookExists)
        {
            return ServiceResult<IReadOnlyList<BookCopyResponse>>.Fail("Book not found.", 404);
        }

        var copies = await db.BookCopies
            .AsNoTracking()
            .Where(c => c.BookId == bookId && c.Status != CopyStatus.Withdrawn)
            .OrderBy(c => c.Barcode)
            .Select(c => new BookCopyResponse(c.Id, c.BookId, c.Barcode, c.Status, c.Location, c.AcquiredOnUtc, c.RowVersion))
            .ToListAsync(ct);

        return ServiceResult<IReadOnlyList<BookCopyResponse>>.Ok(copies);
    }

    public async Task<ServiceResult<IReadOnlyList<BookCopyResponse>>> AddCopiesBatchAsync(
        Guid bookId,
        AddCopiesBatchRequest request,
        CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is not Guid tenantId)
        {
            return ServiceResult<IReadOnlyList<BookCopyResponse>>.Fail("Tenant context is missing.", 400);
        }

        if (request.Count is < 1 or > 100)
        {
            return ServiceResult<IReadOnlyList<BookCopyResponse>>.Fail("Count must be between 1 and 100.", 400);
        }

        var bookExists = await db.Books.AnyAsync(b => b.Id == bookId && !b.IsDeleted, ct);
        if (!bookExists)
        {
            return ServiceResult<IReadOnlyList<BookCopyResponse>>.Fail("Book not found.", 404);
        }

        var copies = await BuildAutoCopiesAsync(tenantId, bookId, request.Count, request.Location, DateTime.UtcNow, ct);
        db.BookCopies.AddRange(copies);
        await db.SaveChangesAsync(ct);
        return ServiceResult<IReadOnlyList<BookCopyResponse>>.Ok(copies.Select(ToCopyResponse).ToList(), 201);
    }

    public async Task<ServiceResult<int>> DeleteCopiesBatchAsync(
        Guid bookId,
        IReadOnlyCollection<Guid> copyIds,
        CancellationToken ct = default)
    {
        if (copyIds is null || copyIds.Count == 0)
        {
            return ServiceResult<int>.Fail("Select at least one copy to delete.", 400);
        }

        var bookExists = await db.Books.AnyAsync(b => b.Id == bookId && !b.IsDeleted, ct);
        if (!bookExists)
        {
            return ServiceResult<int>.Fail("Book not found.", 404);
        }

        var distinctIds = copyIds.Distinct().ToList();
        var copies = await db.BookCopies
            .Where(c => c.BookId == bookId && distinctIds.Contains(c.Id) && c.Status != CopyStatus.Withdrawn)
            .ToListAsync(ct);

        if (copies.Count == 0)
        {
            return ServiceResult<int>.Fail("No matching physical copies found.", 404);
        }

        var targetIds = copies.Select(c => c.Id).ToList();

        var activeLoanCopyIds = await db.Loans
            .AsNoTracking()
            .Where(l => targetIds.Contains(l.BookCopyId) && l.ReturnedOnUtc == null)
            .Select(l => l.BookCopyId)
            .ToHashSetAsync(ct);

        var borrowedCopies = copies
            .Where(c => c.Status == CopyStatus.OnLoan || activeLoanCopyIds.Contains(c.Id))
            .ToList();
        if (borrowedCopies.Count > 0)
        {
            var barcodes = string.Join(", ", borrowedCopies.Select(c => c.Barcode));
            return ServiceResult<int>.Fail($"Cannot delete borrowed copies ({barcodes}). Return them first.", 409);
        }

        var activeHoldCopyIds = await db.Holds
            .AsNoTracking()
            .Where(h => h.AssignedBookCopyId != null
                        && targetIds.Contains(h.AssignedBookCopyId.Value)
                        && h.Status == HoldStatus.ReadyForPickup)
            .Select(h => h.AssignedBookCopyId!.Value)
            .ToHashSetAsync(ct);

        var heldCopies = copies
            .Where(c => c.Status == CopyStatus.OnHold || activeHoldCopyIds.Contains(c.Id))
            .ToList();
        if (heldCopies.Count > 0)
        {
            var barcodes = string.Join(", ", heldCopies.Select(c => c.Barcode));
            return ServiceResult<int>.Fail($"Cannot delete copies assigned to active holds ({barcodes}). Cancel the hold first.", 409);
        }

        var historicalLoanCopyIds = await db.Loans
            .AsNoTracking()
            .Where(l => targetIds.Contains(l.BookCopyId))
            .Select(l => l.BookCopyId)
            .ToHashSetAsync(ct);

        var removableIds = targetIds.Where(id => !historicalLoanCopyIds.Contains(id)).ToList();
        if (removableIds.Count > 0)
        {
            var pastHolds = await db.Holds
                .Where(h => h.AssignedBookCopyId != null && removableIds.Contains(h.AssignedBookCopyId.Value))
                .ToListAsync(ct);
            foreach (var hold in pastHolds)
            {
                hold.AssignedBookCopyId = null;
                hold.RowVersion = Guid.NewGuid().ToByteArray();
            }
        }

        foreach (var copy in copies)
        {
            if (historicalLoanCopyIds.Contains(copy.Id))
            {
                copy.Status = CopyStatus.Withdrawn;
                copy.RowVersion = Guid.NewGuid().ToByteArray();
            }
            else
            {
                db.BookCopies.Remove(copy);
            }
        }

        await db.SaveChangesAsync(ct);
        return ServiceResult<int>.Ok(copies.Count);
    }

    private async Task<List<BookCopy>> BuildAutoCopiesAsync(
        Guid tenantId,
        Guid bookId,
        int count,
        string? location,
        DateTime now,
        CancellationToken ct)
    {
        var sub = (tenantContext.TenantSubdomain ?? "LIB").Trim().ToUpperInvariant();
        var letters = new string(sub.Where(char.IsLetterOrDigit).ToArray());
        var prefix = letters.Length >= 3 ? letters[..3] : letters.PadRight(3, 'X');

        var existingBarcodes = await db.BookCopies
            .AsNoTracking()
            .Select(c => c.Barcode)
            .ToHashSetAsync(StringComparer.OrdinalIgnoreCase, ct);

        var nextNum = 1000;
        foreach (var existing in existingBarcodes)
        {
            if (existing.StartsWith(prefix + "-", StringComparison.OrdinalIgnoreCase)
                && int.TryParse(existing.AsSpan(prefix.Length + 1), out var n)
                && n >= nextNum)
            {
                nextNum = n;
            }
        }

        var shelfLocation = string.IsNullOrWhiteSpace(location) ? "Shelf A" : location.Trim();
        var copies = new List<BookCopy>(count);
        for (var i = 0; i < count; i++)
        {
            string barcode;
            do
            {
                nextNum++;
                barcode = $"{prefix}-{nextNum}";
            } while (!existingBarcodes.Add(barcode));

            copies.Add(new BookCopy
            {
                Id = Guid.NewGuid(),
                TenantId = tenantId,
                BookId = bookId,
                Barcode = barcode,
                Status = CopyStatus.Available,
                Location = shelfLocation,
                AcquiredOnUtc = now,
                RowVersion = Guid.NewGuid().ToByteArray()
            });
        }

        return copies;
    }

    public async Task<ServiceResult<BookResponse>> UploadCoverAsync(
        Guid bookId,
        Stream content,
        string contentType,
        long length,
        CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is not Guid tenantId)
        {
            return ServiceResult<BookResponse>.Fail("Tenant context is missing.", 400);
        }

        if (length <= 0 || length > MaxCoverBytes)
        {
            return ServiceResult<BookResponse>.Fail("Cover image must be between 1 byte and 2 MB.", 400);
        }

        var ext = contentType.ToLowerInvariant() switch
        {
            "image/jpeg" or "image/jpg" => ".jpg",
            "image/png" => ".png",
            _ => null
        };

        if (ext is null)
        {
            return ServiceResult<BookResponse>.Fail("Only JPG and PNG images are allowed.", 400);
        }

        var book = await db.Books.FirstOrDefaultAsync(b => b.Id == bookId && !b.IsDeleted, ct);
        if (book is null)
        {
            return ServiceResult<BookResponse>.Fail("Book not found.", 404);
        }

        if (!string.IsNullOrEmpty(book.CoverImagePath))
        {
            fileStorage.Delete(book.CoverImagePath);
        }

        book.CoverImagePath = await fileStorage.SaveCoverAsync(tenantId, book.Id, content, ext, ct);
        book.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);

        return ServiceResult<BookResponse>.Ok(ToResponse(book));
    }

    public async Task<ServiceResult<(string FullPath, string ContentType)>> GetCoverFileAsync(Guid bookId, CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is not Guid tenantId)
        {
            return ServiceResult<(string, string)>.Fail("Tenant context is missing.", 400);
        }

        var book = await db.Books.AsNoTracking().FirstOrDefaultAsync(b => b.Id == bookId && !b.IsDeleted, ct);
        if (book is null || string.IsNullOrEmpty(book.CoverImagePath))
        {
            return ServiceResult<(string, string)>.Fail("Cover not found.", 404);
        }

        var fullPath = fileStorage.ResolveExistingPath(tenantId, book.CoverImagePath);
        if (fullPath is null)
        {
            return ServiceResult<(string, string)>.Fail("Cover not found.", 404);
        }

        var contentType = fullPath.EndsWith(".png", StringComparison.OrdinalIgnoreCase) ? "image/png" : "image/jpeg";
        return ServiceResult<(string, string)>.Ok((fullPath, contentType));
    }

    private static string NormalizeDigits(string input) =>
        new(input.Where(char.IsDigit).ToArray());

    private static bool TryNormalizeIsbn(string input, out string normalized)
    {
        var chars = input.Where(c => char.IsDigit(c) || c is 'X' or 'x').Select(char.ToUpperInvariant).ToArray();
        normalized = new string(chars);
        if (normalized.Length == 13) return normalized.All(char.IsDigit);
        if (normalized.Length == 10) return normalized[..9].All(char.IsDigit);
        return false;
    }

    private static bool TryMatchCategory(string input, out string matched)
    {
        var match = BookCategories.All.FirstOrDefault(c => string.Equals(c, input.Trim(), StringComparison.OrdinalIgnoreCase));
        matched = match ?? string.Empty;
        return match is not null;
    }

    private static bool IsUniqueViolation(DbUpdateException ex) =>
        ex.InnerException is PostgresException pg && pg.SqlState == PostgresErrorCodes.UniqueViolation;

    private static BookResponse ToResponse(Book b) => new(
        b.Id, b.Title, b.Author, b.Isbn, b.Publisher, b.PublicationYear,
        b.Category, b.Description, b.CoverImagePath is not null, b.CreatedAtUtc, b.UpdatedAtUtc);

    private static BookCopyResponse ToCopyResponse(BookCopy c) => new(
        c.Id, c.BookId, c.Barcode, c.Status, c.Location, c.AcquiredOnUtc, c.RowVersion);
}