namespace LibraryManagement.Core.Interfaces;

public interface ICurrentUserContext
{
    Guid? UserId { get; }
    string? UserName { get; }
    bool IsAuthenticatedRequest { get; }
}
