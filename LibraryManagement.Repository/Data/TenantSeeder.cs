using LibraryManagement.Core.Entities;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Repository.Data;

public static class TenantSeeder
{
    public static async Task SeedAsync(LibraryDbContext db, CancellationToken ct = default)
    {
        var demoTenants = new[]
        {
            new Tenant
            {
                Id = Guid.Parse("11111111-1111-1111-1111-111111111111"),
                Name = "Central City Library",
                Subdomain = "central",
                LogoUrl = "/logos/central.svg",
                ThemeColor = "#1E40AF",
                IsActive = true,
                CreatedAtUtc = DateTime.UtcNow
            },
            new Tenant
            {
                Id = Guid.Parse("22222222-2222-2222-2222-222222222222"),
                Name = "Riverside Library",
                Subdomain = "riverside",
                LogoUrl = "/logos/riverside.svg",
                ThemeColor = "#047857",
                IsActive = true,
                CreatedAtUtc = DateTime.UtcNow
            }
        };

        foreach (var tenant in demoTenants)
        {
            var exists = await db.Tenants.AnyAsync(t => t.Subdomain == tenant.Subdomain, ct);
            if (!exists)
            {
                db.Tenants.Add(tenant);
            }
        }

        await db.SaveChangesAsync(ct);
    }
}
