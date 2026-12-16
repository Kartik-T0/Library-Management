using System.ComponentModel.DataAnnotations;
using LibrarayManagment.Core.Enums;
using LibrarayManagment.Core.Interfaces;

namespace LibrarayManagment.Core.Entities;

public class Hold : ITenantOwned
{
    public Guid Id { get; set; }
    public Guid TenantId { get; set; }
    public Guid BookId { get; set; }
    public Guid MemberId { get; set; }
    public DateTime PlacedOnUtc { get; set; } = DateTime.UtcNow;
    public HoldStatus Status { get; set; } = HoldStatus.Waiting;
    public Guid? AssignedBookCopyId { get; set; }
    public DateTime? ReadyOnUtc { get; set; }
    public DateTime? ExpiresOnUtc { get; set; }

    [Timestamp]
    public byte[] RowVersion { get; set; } = Guid.NewGuid().ToByteArray();

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public Book? Book { get; set; }
    public Member? Member { get; set; }
    public BookCopy? AssignedBookCopy { get; set; }
}
