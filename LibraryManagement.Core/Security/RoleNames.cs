namespace LibraryManagement.Core.Security;

public static class RoleNames
{
    public const string TenantAdmin = "TenantAdmin";
    public const string Librarian = "Librarian";
    public const string Member = "Member";

    public static readonly string[] All = [TenantAdmin, Librarian, Member];
}
