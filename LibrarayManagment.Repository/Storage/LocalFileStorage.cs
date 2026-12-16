using LibrarayManagment.Core.Interfaces;

namespace LibrarayManagment.Repository.Storage;

public class LocalFileStorage(string baseDirectory) : IFileStorage
{
    private readonly string _root = Path.GetFullPath(baseDirectory);

    public async Task<string> SaveCoverAsync(
        Guid tenantId,
        Guid bookId,
        Stream content,
        string extension,
        CancellationToken ct = default)
    {
        var ext = extension.StartsWith('.') ? extension.ToLowerInvariant() : $".{extension.ToLowerInvariant()}";
        var relativePath = Path.Combine("covers", tenantId.ToString("N"), $"{bookId:N}{ext}");
        var fullPath = Path.GetFullPath(Path.Combine(_root, relativePath));

        if (!fullPath.StartsWith(_root, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("Invalid storage path.");
        }

        Directory.CreateDirectory(Path.GetDirectoryName(fullPath)!);

        await using var fs = new FileStream(fullPath, FileMode.Create, FileAccess.Write, FileShare.None);
        await content.CopyToAsync(fs, ct);

        return relativePath.Replace('\\', '/');
    }

    public void Delete(string relativePath)
    {
        if (string.IsNullOrWhiteSpace(relativePath)) return;
        var fullPath = Path.GetFullPath(Path.Combine(_root, relativePath));
        if (fullPath.StartsWith(_root, StringComparison.OrdinalIgnoreCase) && File.Exists(fullPath))
        {
            File.Delete(fullPath);
        }
    }

    public string? ResolveExistingPath(Guid tenantId, string? relativePath)
    {
        if (string.IsNullOrWhiteSpace(relativePath)) return null;
        var tenantPrefix = $"covers/{tenantId:N}/";
        if (!relativePath.Replace('\\', '/').StartsWith(tenantPrefix, StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        var fullPath = Path.GetFullPath(Path.Combine(_root, relativePath));
        return fullPath.StartsWith(_root, StringComparison.OrdinalIgnoreCase) && File.Exists(fullPath)
            ? fullPath
            : null;
    }
}
