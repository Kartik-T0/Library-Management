using LibrarayManagment.Core.Enums;

namespace LibrarayManagment.Service.Interfaces;

public record AuditEntryDto(
    Guid Id,
    Guid? UserId,
    string UserName,
    AuditAction Action,
    string EntityType,
    string EntityId,
    DateTime ChangedOnUtc,
    string? ChangesJson,
    string PreviousHash,
    string EntryHash);

public record AuditQueryFilter(
    string? EntityType = null,
    string? EntityId = null,
    Guid? UserId = null,
    AuditAction? Action = null,
    DateOnly? From = null,
    DateOnly? To = null,
    int Page = 1,
    int PageSize = 25);

public interface IAuditQueryService
{
    Task<ServiceResult<PagedResult<AuditEntryDto>>> GetPagedAsync(
        AuditQueryFilter filter,
        CancellationToken ct = default);

    Task<ServiceResult<AuditEntryDto>> GetByIdAsync(
        Guid id,
        CancellationToken ct = default);

    Task<ServiceResult<IReadOnlyList<AuditEntryDto>>> ExportCsvAsync(
        AuditQueryFilter filter,
        CancellationToken ct = default);
}
