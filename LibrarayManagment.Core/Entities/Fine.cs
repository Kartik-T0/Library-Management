using System.ComponentModel.DataAnnotations;
using LibrarayManagment.Core.Enums;
using LibrarayManagment.Core.Interfaces;

namespace LibrarayManagment.Core.Entities;

public class Fine : ITenantOwned
{
    public Guid Id { get; set; }
    public Guid TenantId { get; set; }
    public Guid MemberId { get; set; }
    public Guid? BorrowId { get; set; }
    public decimal Amount { get; set; }
    public string Currency { get; set; } = "INR";
    public FineReason Reason { get; set; }
    public FineStatus Status { get; set; } = FineStatus.Unpaid;
    public decimal PaidAmount { get; set; }
    public string? Notes { get; set; }
    public DateTime CreatedOnUtc { get; set; } = DateTime.UtcNow;
    public DateTime? ResolvedOnUtc { get; set; }
    public Guid? ResolvedByUserId { get; set; }
    public string? WaiverReason { get; set; }

    [Timestamp]
    public byte[] RowVersion { get; set; } = Guid.NewGuid().ToByteArray();

    public Member? Member { get; set; }
    public Loan? Borrow { get; set; }
}
