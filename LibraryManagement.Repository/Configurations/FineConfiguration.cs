using LibraryManagement.Core.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LibraryManagement.Repository.Configurations;

public class FineConfiguration : IEntityTypeConfiguration<Fine>
{
    public void Configure(EntityTypeBuilder<Fine> builder)
    {
        builder.ToTable("fines");
        builder.HasKey(f => f.Id);

        builder.Property(f => f.Amount).HasPrecision(10, 2).IsRequired();
        builder.Property(f => f.PaidAmount).HasPrecision(10, 2).IsRequired();
        builder.Property(f => f.Currency).IsRequired().HasMaxLength(10);
        builder.Property(f => f.Notes).HasMaxLength(500);
        builder.Property(f => f.WaiverReason).HasMaxLength(500);

        builder.Property(f => f.Reason)
            .HasConversion<string>()
            .HasMaxLength(20)
            .IsRequired();

        builder.Property(f => f.Status)
            .HasConversion<string>()
            .HasMaxLength(20)
            .IsRequired();

        builder.Property(f => f.RowVersion)
            .IsConcurrencyToken()
            .ValueGeneratedNever();

        builder.HasIndex(f => new { f.TenantId, f.MemberId, f.Status });
        builder.HasIndex(f => new { f.TenantId, f.BorrowId });
        builder.HasIndex(f => new { f.TenantId, f.ResolvedOnUtc });

        builder.HasOne(f => f.Member)
            .WithMany()
            .HasForeignKey(f => f.MemberId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(f => f.Borrow)
            .WithMany()
            .HasForeignKey(f => f.BorrowId)
            .OnDelete(DeleteBehavior.SetNull);
    }
}
