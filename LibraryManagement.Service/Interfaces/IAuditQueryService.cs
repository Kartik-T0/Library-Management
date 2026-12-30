using LibraryManagement.Core.Enums;

namespace LibraryManagement.Service.Interfaces;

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

public record AuditUserOptionDto(Guid UserId, string UserName);

public record AuditEntityOptionDto(string EntityType, string EntityId, string Label);

public record AuditFilterOptionsDto(
    IReadOnlyList<AuditUserOptionDto> Users,
    IReadOnlyList<AuditEntityOptionDto> Entities);

public interface IAuditQueryService
{
    ServiceResult<AuditQueryFilter> BuildFilter(
        string? entityType,
        string? entityId,
        Guid? userId,
        string? action,
        DateOnly? from,
        DateOnly? to,
        int page = 1,
        int pageSize = 25);
    Task<ServiceResult<AuditFilterOptionsDto>> GetFilterOptionsAsync(
        CancellationToken ct = default);

    Task<ServiceResult<PagedResult<AuditEntryDto>>> GetPagedAsync(
        AuditQueryFilter filter,
        CancellationToken ct = default);

    Task<ServiceResult<AuditEntryDto>> GetByIdAsync(
        Guid id,
        CancellationToken ct = default);

    Task<ServiceResult<IReadOnlyList<AuditEntryDto>>> ExportCsvAsync(
        AuditQueryFilter filter,
        CancellationToken ct = default);

    Task<ServiceResult<byte[]>> ExportCsvBytesAsync(
        AuditQueryFilter filter,
        CancellationToken ct = default);
}
