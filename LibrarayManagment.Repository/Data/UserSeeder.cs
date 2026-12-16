using LibrarayManagment.Core.Entities;
using LibrarayManagment.Core.Security;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace LibrarayManagment.Repository.Data;

public static class UserSeeder
{
    public static async Task SeedAsync(
        LibraryDbContext db,
        UserManager<AppUser> userManager)
    {
        var tenants = await db.Tenants.AsNoTracking().ToListAsync();
        foreach (var tenant in tenants)
        {
            var demoUsers = new[]
            {
                (Email: $"admin@{tenant.Subdomain}.org", First: "Alex", Last: "Admin", Role: RoleNames.TenantAdmin),
                (Email: $"librarian@{tenant.Subdomain}.org", First: "Jamie", Last: "Librarian", Role: RoleNames.Librarian),
                (Email: $"member@{tenant.Subdomain}.org", First: "Olivia", Last: "Member", Role: RoleNames.Member)
            };

            foreach (var u in demoUsers)
            {
                var existing = await db.Users
                    .IgnoreQueryFilters()
                    .FirstOrDefaultAsync(x => x.TenantId == tenant.Id && x.NormalizedEmail == u.Email.ToUpperInvariant());

                if (existing is null)
                {
                    existing = new AppUser
                    {
                        Id = Guid.NewGuid(),
                        TenantId = tenant.Id,
                        UserName = u.Email,
                        Email = u.Email,
                        FirstName = u.First,
                        LastName = u.Last,
                        EmailConfirmed = true,
                        CreatedAtUtc = DateTime.UtcNow
                    };

                    var created = await userManager.CreateAsync(existing, "Password123");
                    if (!created.Succeeded) continue;
                }

                if (!await userManager.IsInRoleAsync(existing, u.Role))
                {
                    await userManager.AddToRoleAsync(existing, u.Role);
                }
            }
        }
    }
}
