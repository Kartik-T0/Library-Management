using LibrarayManagment.Core.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LibrarayManagment.Repository.Configurations;

public class AuditEntryConfiguration : IEntityTypeConfiguration<AuditEntry>
{
    public void Configure(EntityTypeBuilder<AuditEntry> builder)
    {
        builder.ToTable("audit_entries");

        builder.HasKey(a => a.Id);

        builder.Property(a => a.UserName)
            .IsRequired()
            .HasMaxLength(200);

        builder.Property(a => a.Action)
            .IsRequired()
            .HasConversion<string>()
            .HasMaxLength(32);

        builder.Property(a => a.EntityType)
            .IsRequired()
            .HasMaxLength(100);

        builder.Property(a => a.EntityId)
            .IsRequired()
            .HasMaxLength(100);

        builder.Property(a => a.PreviousHash)
            .IsRequired()
            .HasMaxLength(64);

        builder.Property(a => a.EntryHash)
            .IsRequired()
            .HasMaxLength(64);

        builder.HasIndex(a => new { a.TenantId, a.ChangedOnUtc });
        builder.HasIndex(a => new { a.TenantId, a.EntityType, a.EntityId });
    }
}
