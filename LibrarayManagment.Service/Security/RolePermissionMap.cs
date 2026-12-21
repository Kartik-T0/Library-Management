using LibrarayManagment.Core.Security;

namespace LibrarayManagment.Service.Security;

public static class RolePermissionMap
{
    private static readonly IReadOnlyDictionary<string, string[]> Map = new Dictionary<string, string[]>
    {
        [RoleNames.TenantAdmin] = Permissions.All,
        [RoleNames.Librarian] =
        [
            Permissions.BooksManage,
            Permissions.BooksView,
            Permissions.MembersManage,
            Permissions.MembersView,
            Permissions.LoansIssue,
            Permissions.LoansReturn,
            Permissions.LoansView,
            Permissions.FinesManage,
            Permissions.FinesView,
            Permissions.HoldsPlace,
            Permissions.HoldsManage,
            Permissions.AnnouncementsManage,
            Permissions.ReportsView
        ],
        [RoleNames.Member] =
        [
            Permissions.MembersView,
            Permissions.BooksView,
            Permissions.LoansView,
            Permissions.FinesView,
            Permissions.HoldsPlace
        ]
    };

    public static IReadOnlyCollection<string> GetPermissionsForRoles(IEnumerable<string> roles)
    {
        var result = new HashSet<string>(StringComparer.Ordinal);
        foreach (var role in roles)
        {
            if (Map.TryGetValue(role, out var perms))
            {
                foreach (var p in perms)
                {
                    result.Add(p);
                }
            }
        }
        return result;
    }
}
