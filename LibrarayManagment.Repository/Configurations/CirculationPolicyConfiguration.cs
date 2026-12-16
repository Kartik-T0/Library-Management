using LibrarayManagment.Core.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LibrarayManagment.Repository.Configurations;

public class CirculationPolicyConfiguration : IEntityTypeConfiguration<CirculationPolicy>
{
    public void Configure(EntityTypeBuilder<CirculationPolicy> builder)
    {
        builder.ToTable("circulation_policies");
        builder.HasKey(p => p.Id);
        builder.HasIndex(p => p.TenantId).IsUnique();
        builder.Property(p => p.FineBlockThreshold).HasPrecision(10, 2);
    }
}
