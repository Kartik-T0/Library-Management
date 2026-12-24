using System.ComponentModel.DataAnnotations;
using LibraryManagement.Core.Enums;
using LibraryManagement.Core.Interfaces;

namespace LibraryManagement.Core.Entities;

public class Loan : ITenantOwned
{
    public Guid Id { get; set; }
    public Guid TenantId { get; set; }
    public Guid BookCopyId { get; set; }
    public Guid MemberId { get; set; }
    public DateTime IssuedOnUtc { get; set; } = DateTime.UtcNow;
    public DateTime DueOnUtc { get; set; }
    public DateTime? ReturnedOnUtc { get; set; }
    public int RenewalCount { get; set; }
    public LoanStatus Status { get; set; } = LoanStatus.Open;

    [Timestamp]
    public byte[] RowVersion { get; set; } = Guid.NewGuid().ToByteArray();

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public BookCopy? BookCopy { get; set; }
    public Member? Member { get; set; }
}
