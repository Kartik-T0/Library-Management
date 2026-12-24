using LibraryManagement.Core.Entities;
using LibraryManagement.Core.Enums;
using LibraryManagement.Core.Interfaces;
using LibraryManagement.Core.Security;
using LibraryManagement.Repository.Data;
using LibraryManagement.Service.Interfaces;
using LibraryManagement.Service.Options;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Npgsql;

namespace LibraryManagement.Service.Services;

public class MemberService(
    LibraryDbContext db,
    ITenantContext tenantContext,
    IOptions<FinePolicyOptions> fineOptions) : IMemberService
{
    public async Task<ServiceResult<MemberResponse>> CreateAsync(CreateMemberRequest request, CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is not Guid tenantId)
        {
            return ServiceResult<MemberResponse>.Fail("Tenant context is missing.", 400);
        }

        const int maxAttempts = 3;
        for (var attempt = 1; attempt <= maxAttempts; attempt++)
        {
            var nextNum = await GetNextSequenceNumberAsync(ct);
            var now = DateTime.UtcNow;

            var phone = (request.Phone ?? string.Empty).Trim();
            if (!string.IsNullOrEmpty(phone) && !System.Text.RegularExpressions.Regex.IsMatch(phone, @"^\d{10}$"))
            {
                return ServiceResult<MemberResponse>.Fail("Phone number must be exactly 10 digits.", 400);
            }

            var existingUser = await db.Users.FirstOrDefaultAsync(
                u => u.NormalizedEmail == request.Email.Trim().ToUpperInvariant(), ct);

            var member = new Member
            {
                Id = Guid.NewGuid(),
                TenantId = tenantId,
                UserId = existingUser?.Id,
                MembershipId = $"MEM-{nextNum:D4}",
                FirstName = CapitalizeName(request.FirstName),
                LastName = CapitalizeName(request.LastName),
                Email = request.Email.Trim(),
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
                return ServiceResult<MemberResponse>.Ok(ToResponse(member), 201);
            }
            catch (DbUpdateException ex) when (IsUniqueViolation(ex) && attempt < maxAttempts)
            {
                db.Entry(member).State = EntityState.Detached;
            }
        }

        return ServiceResult<MemberResponse>.Fail("Could not generate a unique MembershipId. Please retry.", 409);
    }

    public async Task<ServiceResult<MemberResponse>> UpdateAsync(Guid id, UpdateMemberRequest request, CancellationToken ct = default)
    {
        var member = await db.Members.FirstOrDefaultAsync(m => m.Id == id, ct);
        if (member is null)
        {
            return ServiceResult<MemberResponse>.Fail("Member not found.", 404);
        }

        var phone = (request.Phone ?? string.Empty).Trim();
        if (!string.IsNullOrEmpty(phone) && !System.Text.RegularExpressions.Regex.IsMatch(phone, @"^\d{10}$"))
        {
            return ServiceResult<MemberResponse>.Fail("Phone number must be exactly 10 digits.", 400);
        }

        member.FirstName = CapitalizeName(request.FirstName);
        member.LastName = CapitalizeName(request.LastName);
        member.Email = request.Email.Trim();
        member.Phone = phone;
        if (request.ExpiresOnUtc.HasValue)
        {
            member.ExpiresOnUtc = request.ExpiresOnUtc.Value.ToUniversalTime();
        }
        member.UpdatedAtUtc = DateTime.UtcNow;

        await db.SaveChangesAsync(ct);
        return ServiceResult<MemberResponse>.Ok(ToResponse(member));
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
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = db.Members.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(m =>
                m.FirstName.ToLower().Contains(term) ||
                m.LastName.ToLower().Contains(term) ||
                m.Email.ToLower().Contains(term) ||
                m.MembershipId.ToLower().Contains(term));
        }

        var totalCount = await query.CountAsync(ct);
        var items = await query
            .OrderByDescending(m => m.CreatedAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(m => ToResponse(m))
            .ToListAsync(ct);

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

        var phone = (request.Phone ?? string.Empty).Trim();
        if (!string.IsNullOrEmpty(phone) && !System.Text.RegularExpressions.Regex.IsMatch(phone, @"^\d{10}$"))
        {
            return ServiceResult<MemberResponse>.Fail("Phone number must be exactly 10 digits.", 400);
        }

        member.FirstName = CapitalizeName(request.FirstName);
        member.LastName = CapitalizeName(request.LastName);
        member.Email = request.Email.Trim();
        member.Phone = phone;
        member.UpdatedAtUtc = DateTime.UtcNow;

        await db.SaveChangesAsync(ct);
        return ServiceResult<MemberResponse>.Ok(ToResponse(member));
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

    public async Task<ServiceResult<bool>> DeleteCompletelyAsync(Guid memberId, CancellationToken ct = default)
    {
        var member = await db.Members.FirstOrDefaultAsync(m => m.Id == memberId, ct);
        if (member is null)
        {
            return ServiceResult<bool>.Fail("Member not found.", 404);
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

    public async Task<bool> IsEligibleToBorrowAsync(Guid memberId, CancellationToken ct = default)
    {
        var member = await db.Members.AsNoTracking().FirstOrDefaultAsync(m => m.Id == memberId, ct);
        if (member is null || member.Status != MemberStatus.Active || member.ExpiresOnUtc <= DateTime.UtcNow)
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

    private static MemberResponse ToResponse(Member m) => new(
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
        m.UpdatedAtUtc);
}
