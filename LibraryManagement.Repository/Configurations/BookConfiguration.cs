using LibraryManagement.Core.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LibraryManagement.Repository.Configurations;

public class BookConfiguration : IEntityTypeConfiguration<Book>
{
    public void Configure(EntityTypeBuilder<Book> builder)
    {
        builder.ToTable("books");
        builder.HasKey(b => b.Id);

        builder.Property(b => b.Title).IsRequired().HasMaxLength(300);
        builder.Property(b => b.Author).IsRequired().HasMaxLength(200);
        builder.Property(b => b.Isbn).IsRequired().HasMaxLength(13);
        builder.Property(b => b.Publisher).HasMaxLength(200);
        builder.Property(b => b.Category).IsRequired().HasMaxLength(80);
        builder.Property(b => b.Description).HasMaxLength(2000);
        builder.Property(b => b.CoverImagePath).HasMaxLength(300);
        builder.Property(b => b.IsDeleted).HasDefaultValue(false);

        builder.HasIndex(b => new { b.TenantId, b.Isbn }).IsUnique();
        builder.HasIndex(b => new { b.TenantId, b.Title });
        builder.HasIndex(b => new { b.TenantId, b.Author });
        builder.HasIndex(b => new { b.TenantId, b.IsDeleted });
    }
}
