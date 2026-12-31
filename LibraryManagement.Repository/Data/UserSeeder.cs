using LibraryManagement.Core.Entities;
using LibraryManagement.Core.Security;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Repository.Data;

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
                (Email: $"member@{tenant.Subdomain}.org", First: "Olivia", Last: "Member", Role: RoleNames.Member),
                (Email: $"phoenix@{tenant.Subdomain}.org", First: "Phoenix", Last: "Baker", Role: RoleNames.Member),
                (Email: $"lana@{tenant.Subdomain}.org", First: "Lana", Last: "Steiner", Role: RoleNames.Member)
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

                // Link any existing Member record with this email in the tenant
                var memberRecord = await db.Members
                    .IgnoreQueryFilters()
                    .FirstOrDefaultAsync(m => m.TenantId == tenant.Id && m.Email == u.Email && m.UserId == null);
                if (memberRecord is not null)
                {
                    memberRecord.UserId = existing.Id;
                    await db.SaveChangesAsync();
                }
            }
        }

        // Link any unlinked Member records to matching AppUser accounts by email in the same tenant
        await ProvisionMissingMemberLoginsAsync(db, userManager);

        // Normalize all existing member profiles: capitalize names and enforce 10-digit phone numbers
        var allMembers = await db.Members.IgnoreQueryFilters().ToListAsync();
        var changed = false;
        foreach (var m in allMembers)
        {
            var capFirst = string.Join(' ', m.FirstName.Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries)
                .Select(w => char.ToUpperInvariant(w[0]) + (w.Length > 1 ? w[1..].ToLowerInvariant() : string.Empty)));
            var capLast = string.Join(' ', m.LastName.Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries)
                .Select(w => char.ToUpperInvariant(w[0]) + (w.Length > 1 ? w[1..].ToLowerInvariant() : string.Empty)));
            if (m.FirstName != capFirst) { m.FirstName = capFirst; changed = true; }
            if (m.LastName != capLast) { m.LastName = capLast; changed = true; }

            var digits = new string((m.Phone ?? string.Empty).Where(char.IsDigit).ToArray());
            if (digits.Length != 10)
            {
                m.Phone = "9876543210";
                changed = true;
            }
            else if (m.Phone != digits)
            {
                m.Phone = digits;
                changed = true;
            }
        }
        if (changed) await db.SaveChangesAsync();
    }

    public static async Task ProvisionMissingMemberLoginsAsync(
        LibraryDbContext db,
        UserManager<AppUser> userManager)
    {
        var unlinkedMembers = await db.Members.IgnoreQueryFilters()
            .Where(m => m.UserId == null && m.Email != string.Empty)
            .ToListAsync();

        var changed = false;
        foreach (var um in unlinkedMembers)
        {
            var trimmedEmail = um.Email.Trim();
            var normalizedEmail = trimmedEmail.ToUpperInvariant();
            var matchedUser = await db.Users.IgnoreQueryFilters()
                .FirstOrDefaultAsync(u => u.TenantId == um.TenantId && u.NormalizedEmail == normalizedEmail);

            if (matchedUser is null)
            {
                matchedUser = new AppUser
                {
                    Id = Guid.NewGuid(),
                    TenantId = um.TenantId,
                    UserName = trimmedEmail,
                    Email = trimmedEmail,
                    FirstName = um.FirstName,
                    LastName = um.LastName,
                    EmailConfirmed = true,
                    CreatedAtUtc = DateTime.UtcNow
                };

                var created = await userManager.CreateAsync(matchedUser, "Password123");
                if (!created.Succeeded) continue;
            }

            if (!await userManager.IsInRoleAsync(matchedUser, RoleNames.Member)
                && !await userManager.IsInRoleAsync(matchedUser, RoleNames.Librarian)
                && !await userManager.IsInRoleAsync(matchedUser, RoleNames.TenantAdmin))
            {
                await userManager.AddToRoleAsync(matchedUser, RoleNames.Member);
            }

            um.UserId = matchedUser.Id;
            changed = true;
        }

        if (changed) await db.SaveChangesAsync();

        // Ensure every AppUser (including seeded Librarians and TenantAdmins) has a Member directory row.
        var usersWithoutMember = await db.Users
            .IgnoreQueryFilters()
            .Where(u => !db.Members.IgnoreQueryFilters().Any(m => m.UserId == u.Id))
            .ToListAsync();

        if (usersWithoutMember.Count > 0)
        {
            var now = DateTime.UtcNow;
            foreach (var tenantUsers in usersWithoutMember.GroupBy(u => u.TenantId))
            {
                var existingMembershipIds = await db.Members
                    .IgnoreQueryFilters()
                    .AsNoTracking()
                    .Where(m => m.TenantId == tenantUsers.Key)
                    .Select(m => m.MembershipId)
                    .ToListAsync();

                var seq = 1;
                foreach (var membershipId in existingMembershipIds)
                {
                    if (membershipId.StartsWith("MEM-", StringComparison.OrdinalIgnoreCase)
                        && int.TryParse(membershipId.AsSpan(4), out var number)
                        && number >= seq)
                    {
                        seq = number + 1;
                    }
                }

                foreach (var u in tenantUsers)
                {
                    db.Members.Add(new Member
                    {
                        Id = Guid.NewGuid(),
                        TenantId = u.TenantId,
                        UserId = u.Id,
                        MembershipId = $"MEM-{seq++:D4}",
                        FirstName = string.IsNullOrWhiteSpace(u.FirstName) ? "Staff" : u.FirstName,
                        LastName = string.IsNullOrWhiteSpace(u.LastName) ? "User" : u.LastName,
                        Email = u.Email ?? string.Empty,
                        Phone = string.Empty,
                        Status = Core.Enums.MemberStatus.Active,
                        JoinedOnUtc = now,
                        ExpiresOnUtc = now.AddYears(5),
                        CreatedAtUtc = now,
                        UpdatedAtUtc = now
                    });
                }
            }
            await db.SaveChangesAsync();
        }
    }
}
