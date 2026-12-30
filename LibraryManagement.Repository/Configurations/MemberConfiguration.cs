using LibraryManagement.Core.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LibraryManagement.Repository.Configurations;

public class MemberConfiguration : IEntityTypeConfiguration<Member>
{
    public void Configure(EntityTypeBuilder<Member> builder)
    {
        builder.ToTable("members");
        builder.HasKey(m => m.Id);

        builder.Property(m => m.MembershipId)
            .IsRequired()
            .HasMaxLength(32);

        builder.Property(m => m.FirstName)
            .IsRequired()
            .HasMaxLength(100);

        builder.Property(m => m.LastName)
            .IsRequired()
            .HasMaxLength(100);

        builder.Property(m => m.Email)
            .IsRequired()
            .HasMaxLength(256);

        builder.Property(m => m.Phone)
            .HasMaxLength(30);

        builder.Property(m => m.Status)
            .HasConversion<string>()
            .HasMaxLength(20)
            .IsRequired();

        builder.Property(m => m.IsDeleted)
            .IsRequired();

        builder.HasIndex(m => new { m.TenantId, m.MembershipId })
            .IsUnique();

        builder.HasIndex(m => new { m.TenantId, m.Email });
        builder.HasIndex(m => new { m.TenantId, m.JoinedOnUtc });
    }
}
