namespace LibrarayManagment.Core.Interfaces;

public interface IFileStorage
{
    Task<string> SaveCoverAsync(Guid tenantId, Guid bookId, Stream content, string extension, CancellationToken ct = default);
    void Delete(string relativePath);
    string? ResolveExistingPath(Guid tenantId, string? relativePath);
}
