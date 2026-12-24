using LibraryManagement.Core.Interfaces;

namespace LibraryManagement.Core.Entities;

public class RenewalRequest : ITenantOwned
{
    public Guid Id { get; set; }
    public Guid TenantId { get; set; }
    public Guid LoanId { get; set; }
    public Guid MemberId { get; set; }
    public string Status { get; set; } = "Pending"; // Pending, Approved, Rejected
    public DateTime RequestedOnUtc { get; set; }
    public DateTime? ReviewedOnUtc { get; set; }
    public Guid? ReviewedByUserId { get; set; }
}
