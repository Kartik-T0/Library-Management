using LibraryManagement.Core.Entities;
using LibraryManagement.Core.Enums;
using LibraryManagement.Core.Interfaces;
using LibraryManagement.Core.Security;
using LibraryManagement.Repository.Data;
using LibraryManagement.Service.Interfaces;
using LibraryManagement.Service.Options;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Npgsql;

namespace LibraryManagement.Service.Services;

public class MemberService(
    LibraryDbContext db,
    ITenantContext tenantContext,
    UserManager<AppUser> userManager,
    IOptions<FinePolicyOptions> fineOptions) : IMemberService
{
    public async Task<ServiceResult<MemberResponse>> CreateAsync(
        CreateMemberRequest request,
        bool callerCanManageRoles = false,
        CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is not Guid tenantId)
        {
            return ServiceResult<MemberResponse>.Fail("Tenant context is missing.", 400);
        }

        var targetRole = string.IsNullOrWhiteSpace(request.Role) ? RoleNames.Member : request.Role.Trim();
        if (!RoleNames.All.Contains(targetRole, StringComparer.Ordinal))
        {
            return ServiceResult<MemberResponse>.Fail($"Invalid role '{targetRole}'. Allowed: {string.Join(", ", RoleNames.All)}", 400);
        }

        if (!string.Equals(targetRole, RoleNames.Member, StringComparison.Ordinal) && !callerCanManageRoles)
        {
            return ServiceResult<MemberResponse>.Fail("Only a Tenant Admin can add Librarians or Admins.", 403);
        }

        var trimmedEmail = request.Email.Trim();
        if (!System.Text.RegularExpressions.Regex.IsMatch(trimmedEmail, @"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$"))
        {
            return ServiceResult<MemberResponse>.Fail("Please enter a valid email address (e.g. name@domain.com).", 400);
        }

        var phone = (request.Phone ?? string.Empty).Trim();
        if (!System.Text.RegularExpressions.Regex.IsMatch(phone, @"^\d{10}$"))
        {
            return ServiceResult<MemberResponse>.Fail("Phone number must contain only digits and be exactly 10 digits.", 400);
        }

        var normalizedEmail = trimmedEmail.ToUpperInvariant();
        var capFirst = CapitalizeName(request.FirstName);
        var capLast = CapitalizeName(request.LastName);

        var duplicateMember = await db.Members.AnyAsync(m => m.Email.ToLower() == trimmedEmail.ToLower(), ct);
        if (duplicateMember)
        {
            return ServiceResult<MemberResponse>.Fail("A member with this email already exists in this library.", 409);
        }

        var existingUser = await db.Users.FirstOrDefaultAsync(
            u => u.NormalizedEmail == normalizedEmail, ct);

        if (existingUser is null)
        {
            var newUser = new AppUser
            {
                Id = Guid.NewGuid(),
                TenantId = tenantId,
                UserName = trimmedEmail,
                Email = trimmedEmail,
                FirstName = capFirst,
                LastName = capLast,
                EmailConfirmed = true,
                CreatedAtUtc = DateTime.UtcNow
            };

            var initialPassword = string.IsNullOrWhiteSpace(request.Password) ? "Password123" : request.Password;
            var userCreated = await userManager.CreateAsync(newUser, initialPassword);
            if (!userCreated.Succeeded)
            {
                var errors = string.Join("; ", userCreated.Errors.Select(e => e.Description));
                return ServiceResult<MemberResponse>.Fail(errors, 400);
            }

            await userManager.AddToRoleAsync(newUser, targetRole);
            // Staff-created account uses a temporary password: force the user to set their own on first login.
            await userManager.AddClaimAsync(newUser, new System.Security.Claims.Claim(AuthService.MustChangePasswordClaim, "true"));
            existingUser = newUser;
        }
        else
        {
            var currentRoles = await userManager.GetRolesAsync(existingUser);
            if (!currentRoles.Contains(targetRole, StringComparer.Ordinal))
            {
                if (callerCanManageRoles && currentRoles.Count > 0)
                {
                    await userManager.RemoveFromRolesAsync(existingUser, currentRoles);
                }
                if (callerCanManageRoles || currentRoles.Count == 0)
                {
                    await userManager.AddToRoleAsync(existingUser, targetRole);
                }
            }
        }

        const int maxAttempts = 3;
        for (var attempt = 1; attempt <= maxAttempts; attempt++)
        {
            var nextNum = await GetNextSequenceNumberAsync(ct);
            var now = DateTime.UtcNow;

            var member = new Member
            {
                Id = Guid.NewGuid(),
                TenantId = tenantId,
                UserId = existingUser.Id,
                MembershipId = $"MEM-{nextNum:D4}",
                FirstName = capFirst,
                LastName = capLast,
                Email = trimmedEmail,
                Phone = phone,
                Status = MemberStatus.Active,
                JoinedOnUtc = now,
                ExpiresOnUtc = request.ExpiresOnUtc?.ToUniversalTime() ?? now.AddYears(1),
                CreatedAtUtc = now,
                UpdatedAtUtc = now
            };

            db.Members.Add(member);
            try
            {
                await db.SaveChangesAsync(ct);
                return ServiceResult<MemberResponse>.Ok(ToResponse(member, targetRole), 201);
            }
            catch (DbUpdateException ex) when (IsUniqueViolation(ex) && attempt < maxAttempts)
            {
                db.Entry(member).State = EntityState.Detached;
            }
        }

        return ServiceResult<MemberResponse>.Fail("Could not generate a unique MembershipId. Please retry.", 409);
    }

    public async Task<ServiceResult<MemberResponse>> UpdateAsync(
        Guid id,
        UpdateMemberRequest request,
        CancellationToken ct = default,
        bool callerCanManageRoles = true)
    {
        var member = await db.Members.FirstOrDefaultAsync(m => m.Id == id, ct);
        if (member is null)
        {
            return ServiceResult<MemberResponse>.Fail("Member not found.", 404);
        }

        var capFirst = CapitalizeName(request.FirstName);
        var capLast = CapitalizeName(request.LastName);
        if (string.IsNullOrEmpty(capFirst) || string.IsNullOrEmpty(capLast))
        {
            return ServiceResult<MemberResponse>.Fail("First name and last name are required.", 400);
        }

        var trimmedEmail = request.Email.Trim();
        if (!System.Text.RegularExpressions.Regex.IsMatch(trimmedEmail, @"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$"))
        {
            return ServiceResult<MemberResponse>.Fail("Please enter a valid email address (e.g. name@domain.com).", 400);
        }

        var phone = (request.Phone ?? string.Empty).Trim();
        if (!System.Text.RegularExpressions.Regex.IsMatch(phone, @"^\d{10}$"))
        {
            return ServiceResult<MemberResponse>.Fail("Phone number must be 10 digits.", 400);
        }

        var duplicateMember = await db.Members.AnyAsync(
            m => m.Id != id && m.Email.ToLower() == trimmedEmail.ToLower(), ct);
        if (duplicateMember)
        {
            return ServiceResult<MemberResponse>.Fail("Another member with this email already exists in this library.", 409);
        }

        AppUser? linkedUser = null;
        IList<string> currentRoles = Array.Empty<string>();
        if (member.UserId is Guid linkedUserId)
        {
            linkedUser = await db.Users.FirstOrDefaultAsync(u => u.Id == linkedUserId, ct);
            if (linkedUser is not null)
            {
                currentRoles = await userManager.GetRolesAsync(linkedUser);
            }
        }

        var currentRole = currentRoles.Contains(RoleNames.TenantAdmin, StringComparer.Ordinal)
            ? RoleNames.TenantAdmin
            : currentRoles.Contains(RoleNames.Librarian, StringComparer.Ordinal)
                ? RoleNames.Librarian
                : RoleNames.Member;

        if (!callerCanManageRoles && (currentRole == RoleNames.TenantAdmin || currentRole == RoleNames.Librarian))
        {
            return ServiceResult<MemberResponse>.Fail("Only a Tenant Admin can edit a Librarian or Admin account.", 403);
        }

        var effectiveRole = currentRole;
        if (!string.IsNullOrWhiteSpace(request.Role))
        {
            var requestedRole = request.Role.Trim();
            if (!RoleNames.All.Contains(requestedRole, StringComparer.Ordinal))
            {
                return ServiceResult<MemberResponse>.Fail($"Invalid role '{requestedRole}'. Allowed: {string.Join(", ", RoleNames.All)}", 400);
            }

            if (!callerCanManageRoles && !string.Equals(requestedRole, currentRole, StringComparison.Ordinal))
            {
                return ServiceResult<MemberResponse>.Fail("Only a Tenant Admin can change roles.", 403);
            }

            if (linkedUser is not null && callerCanManageRoles && !currentRoles.Contains(requestedRole, StringComparer.Ordinal))
            {
                if (currentRoles.Count > 0)
                {
                    await userManager.RemoveFromRolesAsync(linkedUser, currentRoles);
                }
                await userManager.AddToRoleAsync(linkedUser, requestedRole);
            }
            effectiveRole = requestedRole;
        }

        if (linkedUser is not null)
        {
            linkedUser.FirstName = capFirst;
            linkedUser.LastName = capLast;
            if (!string.Equals(linkedUser.Email, trimmedEmail, StringComparison.OrdinalIgnoreCase))
            {
                var normalizedEmail = trimmedEmail.ToUpperInvariant();
                var emailTaken = await db.Users.AnyAsync(
                    u => u.Id != linkedUser.Id && u.NormalizedEmail == normalizedEmail, ct);
                if (emailTaken)
                {
                    return ServiceResult<MemberResponse>.Fail("Another user account already uses this email in this library.", 409);
                }
                linkedUser.Email = trimmedEmail;
                linkedUser.NormalizedEmail = normalizedEmail;
                linkedUser.UserName = trimmedEmail;
                linkedUser.NormalizedUserName = normalizedEmail;
            }

            if (!string.IsNullOrWhiteSpace(request.Password))
            {
                if (!callerCanManageRoles)
                {
                    return ServiceResult<MemberResponse>.Fail("Only a Tenant Admin can change user passwords.", 403);
                }
                var resetToken = await userManager.GeneratePasswordResetTokenAsync(linkedUser);
                var pwResult = await userManager.ResetPasswordAsync(linkedUser, resetToken, request.Password.Trim());
                if (!pwResult.Succeeded)
                {
                    var pwErrors = string.Join("; ", pwResult.Errors.Select(e => e.Description));
                    return ServiceResult<MemberResponse>.Fail(string.IsNullOrWhiteSpace(pwErrors) ? "Could not update password." : pwErrors, 400);
                }
            }
        }
        else if (!string.IsNullOrWhiteSpace(request.Password) && !callerCanManageRoles)
        {
            return ServiceResult<MemberResponse>.Fail("Only a Tenant Admin can change user passwords.", 403);
        }

        member.FirstName = capFirst;
        member.LastName = capLast;
        member.Email = trimmedEmail;
        member.Phone = phone;
        if (request.ExpiresOnUtc.HasValue)
        {
            member.ExpiresOnUtc = request.ExpiresOnUtc.Value.ToUniversalTime();
        }
        member.UpdatedAtUtc = DateTime.UtcNow;

        await db.SaveChangesAsync(ct);
        return ServiceResult<MemberResponse>.Ok(ToResponse(member, effectiveRole));
    }

    public async Task<ServiceResult<MemberResponse>> SetStatusAsync(Guid id, MemberStatus status, CancellationToken ct = default)
    {
        var member = await db.Members.FirstOrDefaultAsync(m => m.Id == id, ct);
        if (member is null)
        {
            return ServiceResult<MemberResponse>.Fail("Member not found.", 404);
        }

        if (member.Status == MemberStatus.Deactivated && status != MemberStatus.Deactivated)
        {
            return ServiceResult<MemberResponse>.Fail("A deactivated member cannot be reactivated; create a new member record instead.", 400);
        }

        member.Status = status;
        member.UpdatedAtUtc = DateTime.UtcNow;

        // TODO (Module 11): write audit log entry for member status change (oldStatus -> status, actor, timestamp)

        await db.SaveChangesAsync(ct);
        return ServiceResult<MemberResponse>.Ok(ToResponse(member));
    }

    public async Task<ServiceResult<MemberResponse>> GetByIdAsync(Guid id, CancellationToken ct = default)
    {
        var member = await db.Members.AsNoTracking().FirstOrDefaultAsync(m => m.Id == id, ct);
        return member is null
            ? ServiceResult<MemberResponse>.Fail("Member not found.", 404)
            : ServiceResult<MemberResponse>.Ok(ToResponse(member));
    }

    public async Task<ServiceResult<PagedResult<MemberResponse>>> SearchAsync(
        string? search,
        int page = 1,
        int pageSize = 20,
        string? roleFilter = null,
        bool callerCanManageRoles = false,
        CancellationToken ct = default,
        bool includeDeleted = false)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = db.Members.AsNoTracking();
        query = query.Where(m => m.IsDeleted == includeDeleted);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(m =>
                m.FirstName.ToLower().Contains(term) ||
                m.LastName.ToLower().Contains(term) ||
                m.Email.ToLower().Contains(term) ||
                m.MembershipId.ToLower().Contains(term));
        }

        // Librarians only see Member accounts; TenantAdmins can view All or filter by role.
        var effectiveFilter = callerCanManageRoles ? roleFilter?.Trim() : RoleNames.Member;
        if (!string.IsNullOrWhiteSpace(effectiveFilter) &&
            !string.Equals(effectiveFilter, "All", StringComparison.OrdinalIgnoreCase))
        {
            if (string.Equals(effectiveFilter, RoleNames.TenantAdmin, StringComparison.OrdinalIgnoreCase))
            {
                var adminUserIds = from ur in db.UserRoles.AsNoTracking()
                                   join r in db.Roles.AsNoTracking() on ur.RoleId equals r.Id
                                   where r.Name == RoleNames.TenantAdmin
                                   select ur.UserId;
                query = query.Where(m => m.UserId.HasValue && adminUserIds.Contains(m.UserId.Value));
            }
            else if (string.Equals(effectiveFilter, RoleNames.Librarian, StringComparison.OrdinalIgnoreCase))
            {
                var librarianUserIds = from ur in db.UserRoles.AsNoTracking()
                                       join r in db.Roles.AsNoTracking() on ur.RoleId equals r.Id
                                       where r.Name == RoleNames.Librarian
                                       select ur.UserId;
                query = query.Where(m => m.UserId.HasValue && librarianUserIds.Contains(m.UserId.Value));
            }
            else if (string.Equals(effectiveFilter, RoleNames.Member, StringComparison.OrdinalIgnoreCase))
            {
                var staffUserIds = from ur in db.UserRoles.AsNoTracking()
                                   join r in db.Roles.AsNoTracking() on ur.RoleId equals r.Id
                                   where r.Name == RoleNames.TenantAdmin || r.Name == RoleNames.Librarian
                                   select ur.UserId;
                query = query.Where(m => !m.UserId.HasValue || !staffUserIds.Contains(m.UserId.Value));
            }
        }

        var totalCount = await query.CountAsync(ct);
        var rawMembers = await query
            .OrderByDescending(m => m.CreatedAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        var userIds = rawMembers
            .Where(m => m.UserId.HasValue)
            .Select(m => m.UserId!.Value)
            .Distinct()
            .ToList();

        var roleByUserId = new Dictionary<Guid, string>();
        if (userIds.Count > 0)
        {
            var roleRows = await (
                from ur in db.UserRoles.AsNoTracking()
                join r in db.Roles.AsNoTracking() on ur.RoleId equals r.Id
                where userIds.Contains(ur.UserId) && r.Name != null
                select new { ur.UserId, RoleName = r.Name! }
            ).ToListAsync(ct);

            foreach (var grp in roleRows.GroupBy(x => x.UserId))
            {
                roleByUserId[grp.Key] = grp.Any(x => x.RoleName == RoleNames.TenantAdmin)
                    ? RoleNames.TenantAdmin
                    : grp.Any(x => x.RoleName == RoleNames.Librarian)
                        ? RoleNames.Librarian
                        : RoleNames.Member;
            }
        }

        var items = rawMembers
            .Select(m => ToResponse(
                m,
                m.UserId.HasValue && roleByUserId.TryGetValue(m.UserId.Value, out var r) ? r : RoleNames.Member))
            .ToList();

        return ServiceResult<PagedResult<MemberResponse>>.Ok(new PagedResult<MemberResponse>(items, totalCount, page, pageSize));
    }

    public async Task<ServiceResult<MemberResponse>> GetOwnProfileAsync(Guid userId, CancellationToken ct = default)
    {
        var member = await db.Members.AsNoTracking().FirstOrDefaultAsync(m => m.UserId == userId, ct);
        return member is null
            ? ServiceResult<MemberResponse>.Fail("Member profile not found.", 404)
            : ServiceResult<MemberResponse>.Ok(ToResponse(member));
    }

    public async Task<ServiceResult<MemberResponse>> UpdateOwnProfileAsync(
        Guid userId,
        UpdateOwnProfileRequest request,
        CancellationToken ct = default)
    {
        var member = await db.Members.FirstOrDefaultAsync(m => m.UserId == userId, ct);
        if (member is null)
        {
            return ServiceResult<MemberResponse>.Fail("Member profile not found.", 404);
        }

        var capFirst = CapitalizeName(request.FirstName);
        var capLast = CapitalizeName(request.LastName);
        if (string.IsNullOrEmpty(capFirst) || string.IsNullOrEmpty(capLast))
        {
            return ServiceResult<MemberResponse>.Fail("First name and last name are required.", 400);
        }

        var trimmedEmail = request.Email.Trim();
        if (!System.Text.RegularExpressions.Regex.IsMatch(trimmedEmail, @"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$"))
        {
            return ServiceResult<MemberResponse>.Fail("Please enter a valid email address (e.g. name@domain.com).", 400);
        }

        var phone = (request.Phone ?? string.Empty).Trim();
        if (!System.Text.RegularExpressions.Regex.IsMatch(phone, @"^\d{10}$"))
        {
            return ServiceResult<MemberResponse>.Fail("Phone number must be 10 digits.", 400);
        }

        var duplicateMember = await db.Members.AnyAsync(
            m => m.Id != member.Id && m.Email.ToLower() == trimmedEmail.ToLower(), ct);
        if (duplicateMember)
        {
            return ServiceResult<MemberResponse>.Fail("Another member with this email already exists in this library.", 409);
        }

        var linkedUser = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct);
        if (linkedUser is not null)
        {
            linkedUser.FirstName = capFirst;
            linkedUser.LastName = capLast;
            if (!string.Equals(linkedUser.Email, trimmedEmail, StringComparison.OrdinalIgnoreCase))
            {
                var normalizedEmail = trimmedEmail.ToUpperInvariant();
                var emailTaken = await db.Users.AnyAsync(
                    u => u.Id != linkedUser.Id && u.NormalizedEmail == normalizedEmail, ct);
                if (emailTaken)
                {
                    return ServiceResult<MemberResponse>.Fail("Another user account already uses this email in this library.", 409);
                }

                linkedUser.Email = trimmedEmail;
                linkedUser.NormalizedEmail = normalizedEmail;
                linkedUser.UserName = trimmedEmail;
                linkedUser.NormalizedUserName = normalizedEmail;
            }
        }

        member.FirstName = capFirst;
        member.LastName = capLast;
        member.Email = trimmedEmail;
        member.Phone = phone;
        member.UpdatedAtUtc = DateTime.UtcNow;

        await db.SaveChangesAsync(ct);
        return ServiceResult<MemberResponse>.Ok(ToResponse(member));
    }

    public async Task<ServiceResult<bool>> DeleteOwnProfileAsync(Guid userId, CancellationToken ct = default)
    {
        var own = await GetOwnProfileAsync(userId, ct);
        if (!own.Succeeded)
        {
            return ServiceResult<bool>.Fail(own.Error ?? "Member profile not found.", own.StatusCode);
        }

        return await DeleteCompletelyAsync(own.Data!.Id, ct);
    }

    public async Task<ServiceResult<MemberResponse>> LinkUserAsync(Guid memberId, Guid userId, CancellationToken ct = default)
    {
        var member = await db.Members.FirstOrDefaultAsync(m => m.Id == memberId, ct);
        if (member is null)
        {
            return ServiceResult<MemberResponse>.Fail("Member not found.", 404);
        }

        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId, ct);
        if (user is null)
        {
            return ServiceResult<MemberResponse>.Fail("User not found in this tenant.", 404);
        }

        var alreadyLinked = await db.Members.AnyAsync(m => m.UserId == userId && m.Id != memberId, ct);
        if (alreadyLinked)
        {
            return ServiceResult<MemberResponse>.Fail("User is already linked to another member.", 409);
        }

        member.UserId = userId;
        member.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);

        return ServiceResult<MemberResponse>.Ok(ToResponse(member));
    }

    public async Task<ServiceResult<bool>> DeleteCompletelyAsync(Guid memberId, CancellationToken ct = default, bool callerCanManageRoles = true)
    {
        var member = await db.Members.FirstOrDefaultAsync(m => m.Id == memberId, ct);
        if (member is null)
        {
            return ServiceResult<bool>.Fail("Member not found.", 404);
        }

        if (!callerCanManageRoles && member.UserId is Guid targetUid)
        {
            var targetIsStaff = await (
                from ur in db.UserRoles.AsNoTracking()
                join r in db.Roles.AsNoTracking() on ur.RoleId equals r.Id
                where ur.UserId == targetUid
                      && (r.Name == RoleNames.TenantAdmin || r.Name == RoleNames.Librarian)
                select ur.RoleId
            ).AnyAsync(ct);

            if (targetIsStaff)
            {
                return ServiceResult<bool>.Fail("Only a Tenant Admin can delete a Librarian or Admin account.", 403);
            }
        }

        var hasOpenBorrows = await db.Loans.AnyAsync(l => l.MemberId == memberId && l.Status == LoanStatus.Open, ct);
        if (hasOpenBorrows)
        {
            return ServiceResult<bool>.Fail("Cannot delete profile while there are unreturned borrowed books. Please return all books first.", 409);
        }

        var hasUnpaidFines = await db.Fines.AnyAsync(
            f => f.MemberId == memberId && (f.Status == FineStatus.Unpaid || f.Status == FineStatus.PartiallyPaid), ct);
        if (hasUnpaidFines)
        {
            return ServiceResult<bool>.Fail("Cannot delete profile while there are unpaid fines. Please pay or waive all fines first.", 409);
        }

        // Release any copies currently out on loan or reserved on hold for this member
        var openLoanCopyIds = await db.Loans
            .Where(l => l.MemberId == memberId && l.Status == LoanStatus.Open)
            .Select(l => l.BookCopyId)
            .ToListAsync(ct);

        var readyHoldCopyIds = await db.Holds
            .Where(h => h.MemberId == memberId && h.AssignedBookCopyId != null)
            .Select(h => h.AssignedBookCopyId!.Value)
            .ToListAsync(ct);

        var copyIdsToFree = openLoanCopyIds.Concat(readyHoldCopyIds).Distinct().ToList();
        if (copyIdsToFree.Count > 0)
        {
            var copies = await db.BookCopies.Where(c => copyIdsToFree.Contains(c.Id)).ToListAsync(ct);
            foreach (var c in copies)
            {
                c.Status = CopyStatus.Available;
            }
        }

        await using var tx = await db.Database.BeginTransactionAsync(ct);

        db.ProfileOtps.RemoveRange(db.ProfileOtps.Where(x => x.MemberId == memberId));
        db.Notices.RemoveRange(db.Notices.Where(x => x.MemberId == memberId));
        db.RenewalRequests.RemoveRange(db.RenewalRequests.Where(x => x.MemberId == memberId));
        db.Fines.RemoveRange(db.Fines.Where(x => x.MemberId == memberId));
        db.Holds.RemoveRange(db.Holds.Where(x => x.MemberId == memberId));
        db.Loans.RemoveRange(db.Loans.Where(x => x.MemberId == memberId));
        await db.SaveChangesAsync(ct);

        db.Members.Remove(member);
        await db.SaveChangesAsync(ct);

        AppUser? userToDelete = null;
        if (member.UserId is Guid userId)
        {
            userToDelete = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct);
        }
        else if (!string.IsNullOrWhiteSpace(member.Email))
        {
            var normalizedEmail = member.Email.Trim().ToUpperInvariant();
            var candidate = await db.Users.FirstOrDefaultAsync(u => u.NormalizedEmail == normalizedEmail, ct);
            if (candidate is not null)
            {
                var hasStaffRole = await (
                    from ur in db.UserRoles
                    join r in db.Roles on ur.RoleId equals r.Id
                    where ur.UserId == candidate.Id
                          && (r.Name == RoleNames.TenantAdmin || r.Name == RoleNames.Librarian)
                    select ur.RoleId
                ).AnyAsync(ct);

                if (!hasStaffRole)
                {
                    userToDelete = candidate;
                }
            }
        }

        if (userToDelete is not null)
        {
            db.RefreshTokens.RemoveRange(db.RefreshTokens.Where(r => r.UserId == userToDelete.Id));
            await db.SaveChangesAsync(ct);
            db.Users.Remove(userToDelete);
            await db.SaveChangesAsync(ct);
        }

        await tx.CommitAsync(ct);
        return ServiceResult<bool>.Ok(true);
    }

    public async Task<ServiceResult<bool>> DeleteAsync(
        Guid memberId,
        CancellationToken ct = default,
        bool callerCanManageRoles = true)
    {
        var member = await db.Members.FirstOrDefaultAsync(m => m.Id == memberId, ct);
        if (member is null)
        {
            return ServiceResult<bool>.Fail("Member not found.", 404);
        }

        if (!callerCanManageRoles && member.UserId is Guid targetUid)
        {
            var targetIsStaff = await (
                from ur in db.UserRoles.AsNoTracking()
                join r in db.Roles.AsNoTracking() on ur.RoleId equals r.Id
                where ur.UserId == targetUid
                      && (r.Name == RoleNames.TenantAdmin || r.Name == RoleNames.Librarian)
                select ur.RoleId
            ).AnyAsync(ct);

            if (targetIsStaff)
            {
                return ServiceResult<bool>.Fail("Only a Tenant Admin can delete a Librarian or Admin account.", 403);
            }
        }

        if (member.IsDeleted)
        {
            return await DeleteCompletelyAsync(memberId, ct, callerCanManageRoles);
        }

        member.IsDeleted = true;
        member.DeletedAtUtc = DateTime.UtcNow;
        member.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return ServiceResult<bool>.Ok(true);
    }

    public async Task<bool> IsEligibleToBorrowAsync(Guid memberId, CancellationToken ct = default)
    {
        var member = await db.Members.AsNoTracking().FirstOrDefaultAsync(m => m.Id == memberId, ct);
        if (member is null || member.IsDeleted || member.Status != MemberStatus.Active || member.ExpiresOnUtc <= DateTime.UtcNow)
        {
            return false;
        }

        var unpaidBalance = await db.Fines
            .AsNoTracking()
            .Where(f => f.MemberId == memberId && (f.Status == FineStatus.Unpaid || f.Status == FineStatus.PartiallyPaid))
            .SumAsync(f => f.Amount - f.PaidAmount, ct);

        return unpaidBalance <= fineOptions.Value.BorrowBlockThreshold;
    }

    private static string CapitalizeName(string value)
    {
        var trimmed = value.Trim();
        if (string.IsNullOrEmpty(trimmed)) return string.Empty;
        return string.Join(' ', trimmed.Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Select(w => char.ToUpperInvariant(w[0]) + (w.Length > 1 ? w[1..].ToLowerInvariant() : string.Empty)));
    }

    private async Task<int> GetNextSequenceNumberAsync(CancellationToken ct)
    {
        var ids = await db.Members
            .AsNoTracking()
            .Select(m => m.MembershipId)
            .ToListAsync(ct);

        var max = 0;
        foreach (var id in ids)
        {
            if (id.StartsWith("MEM-", StringComparison.OrdinalIgnoreCase)
                && int.TryParse(id.AsSpan(4), out var num)
                && num > max)
            {
                max = num;
            }
        }

        return max + 1;
    }

    private static bool IsUniqueViolation(DbUpdateException ex) =>
        ex.InnerException is PostgresException pg && pg.SqlState == PostgresErrorCodes.UniqueViolation;

    private static MemberResponse ToResponse(Member m, string role = RoleNames.Member) => new(
        m.Id,
        m.UserId,
        m.MembershipId,
        m.FirstName,
        m.LastName,
        m.Email,
        m.Phone,
        m.Status,
        m.JoinedOnUtc,
        m.ExpiresOnUtc,
        m.CreatedAtUtc,
        m.UpdatedAtUtc,
        role,
        m.IsDeleted,
        m.DeletedAtUtc);
}
