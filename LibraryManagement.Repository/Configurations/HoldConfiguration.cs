using LibraryManagement.Core.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LibraryManagement.Repository.Configurations;

public class HoldConfiguration : IEntityTypeConfiguration<Hold>
{
    public void Configure(EntityTypeBuilder<Hold> builder)
    {
        builder.ToTable("holds");
        builder.HasKey(h => h.Id);

        builder.Property(h => h.Status)
            .HasConversion<string>()
            .HasMaxLength(24)
            .IsRequired();

        builder.Property(h => h.RowVersion)
            .IsConcurrencyToken()
            .ValueGeneratedNever();

        builder.HasIndex(h => new { h.TenantId, h.BookId, h.Status });
        builder.HasIndex(h => new { h.TenantId, h.MemberId, h.Status });
        builder.HasIndex(h => new { h.TenantId, h.BookId, h.MemberId })
            .IsUnique()
            .HasFilter("\"Status\" IN ('Waiting', 'ReadyForPickup')");

        builder.HasOne(h => h.Book)
            .WithMany()
            .HasForeignKey(h => h.BookId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(h => h.Member)
            .WithMany()
            .HasForeignKey(h => h.MemberId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(h => h.AssignedBookCopy)
            .WithMany()
            .HasForeignKey(h => h.AssignedBookCopyId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
