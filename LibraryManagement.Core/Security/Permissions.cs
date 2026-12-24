namespace LibraryManagement.Core.Security;

public static class Permissions
{
    public const string ClaimType = "permission";

    public const string BooksManage = "books.manage";
    public const string BooksView = "books.view";
    public const string MembersManage = "members.manage";
    public const string MembersView = "members.view";
    public const string LoansIssue = "loans.issue";
    public const string LoansReturn = "loans.return";
    public const string LoansView = "loans.view";
    public const string FinesManage = "fines.manage";
    public const string FinesView = "fines.view";
    public const string TenantManage = "tenant.manage";
    public const string AuditView = "audit.view";
    public const string HoldsPlace = "holds.place";
    public const string HoldsManage = "holds.manage";
    public const string AnnouncementsManage = "announcements.manage";
    public const string ReportsView = "reports.view";

    public static readonly string[] All =
    [
        BooksManage,
        BooksView,
        MembersManage,
        MembersView,
        LoansIssue,
        LoansReturn,
        LoansView,
        FinesManage,
        FinesView,
        TenantManage,
        AuditView,
        HoldsPlace,
        HoldsManage,
        AnnouncementsManage,
        ReportsView
    ];
}
