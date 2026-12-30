using LibraryManagement.Core.Entities;
using LibraryManagement.Core.Enums;
using LibraryManagement.Core.Interfaces;
using LibraryManagement.Repository.Data;
using LibraryManagement.Service.Interfaces;
using LibraryManagement.Service.Options;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Npgsql;

namespace LibraryManagement.Service.Services;

public class HoldService(
    LibraryDbContext db,
    ITenantContext tenantContext,
    IMemberService memberService,
    IOptions<HoldPolicyOptions> holdOptions) : IHoldService
{
    private readonly HoldPolicyOptions _options = holdOptions.Value;

    public async Task<ServiceResult<HoldResponse>> PlaceAsync(
        PlaceHoldRequest request,
        Guid? currentUserId,
        bool isStaff,
        CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is not Guid tenantId)
        {
            return ServiceResult<HoldResponse>.Fail("Tenant context is missing.", 400);
        }

        Member? member;
        if (isStaff && request.MemberId.HasValue)
        {
            member = await db.Members.AsNoTracking().FirstOrDefaultAsync(m => m.Id == request.MemberId.Value, ct);
        }
        else if (currentUserId.HasValue)
        {
            member = await db.Members.AsNoTracking().FirstOrDefaultAsync(m => m.UserId == currentUserId.Value, ct);
        }
        else
        {
            member = null;
        }

        if (member is null)
        {
            return ServiceResult<HoldResponse>.Fail("Member not found.", 404);
        }

        if (!await memberService.IsEligibleToBorrowAsync(member.Id, ct))
        {
            var reason = member.Status switch
            {
                MemberStatus.Suspended => "Your account is suspended. You cannot place holds.",
                MemberStatus.Deactivated => "Your account is deactivated. You cannot place holds.",
                MemberStatus.Expired => "Your membership has expired. You cannot place holds.",
                _ when member.ExpiresOnUtc <= DateTime.UtcNow => "Your membership has expired. You cannot place holds.",
                _ => "You have unpaid fines exceeding the limit. You cannot place holds."
            };
            return ServiceResult<HoldResponse>.Fail(reason, 422);
        }

        // TODO (Module 8): block holds if member has unpaid fines above threshold

        var book = await db.Books.AsNoTracking().FirstOrDefaultAsync(b => b.Id == request.BookId, ct);
        if (book is null)
        {
            return ServiceResult<HoldResponse>.Fail("Book not found.", 404);
        }

        var hasAvailableCopy = await db.BookCopies.AnyAsync(
            c => c.BookId == book.Id && c.Status == CopyStatus.Available, ct);
        if (hasAvailableCopy)
        {
            return ServiceResult<HoldResponse>.Fail("Copies are currently available; please borrow a copy instead of placing a hold.", 422);
        }

        var alreadyBorrowed = await db.Loans.AnyAsync(
            l => l.MemberId == member.Id && l.Status == LoanStatus.Open && l.BookCopy!.BookId == book.Id, ct);
        if (alreadyBorrowed)
        {
            return ServiceResult<HoldResponse>.Fail("You already have this title borrowed.", 422);
        }

        var activeHoldCount = await db.Holds.CountAsync(
            h => h.MemberId == member.Id && (h.Status == HoldStatus.Waiting || h.Status == HoldStatus.ReadyForPickup), ct);
        if (activeHoldCount >= _options.MaxActiveHoldsPerMember)
        {
            return ServiceResult<HoldResponse>.Fail($"Maximum active holds ({_options.MaxActiveHoldsPerMember}) reached.", 422);
        }

        var now = DateTime.UtcNow;
        var hold = new Hold
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            BookId = book.Id,
            MemberId = member.Id,
            PlacedOnUtc = now,
            Status = HoldStatus.Waiting,
            RowVersion = Guid.NewGuid().ToByteArray(),
            CreatedAtUtc = now
        };

        db.Holds.Add(hold);
        try
        {
            await db.SaveChangesAsync(ct);
            var queuePos = await db.Holds.CountAsync(
                h => h.BookId == book.Id && h.Status == HoldStatus.Waiting && h.PlacedOnUtc <= hold.PlacedOnUtc, ct);

            return ServiceResult<HoldResponse>.Ok(new HoldResponse(
                hold.Id,
                book.Id,
                book.Title,
                member.Id,
                $"{member.FirstName} {member.LastName}".Trim(),
                hold.PlacedOnUtc,
                hold.Status,
                queuePos,
                hold.AssignedBookCopyId,
                null,
                hold.ReadyOnUtc,
                hold.ExpiresOnUtc), 201);
        }
        catch (DbUpdateException ex) when (IsUniqueViolation(ex))
        {
            return ServiceResult<HoldResponse>.Fail("Member already has an active hold on this title.", 409);
        }
    }

    public async Task<ServiceResult<HoldResponse>> CancelAsync(
        Guid holdId,
        Guid? currentUserId,
        bool isStaff,
        CancellationToken ct = default)
    {
        var hold = await db.Holds
            .Include(h => h.Book)
            .Include(h => h.Member)
            .Include(h => h.AssignedBookCopy)
            .FirstOrDefaultAsync(h => h.Id == holdId, ct);

        if (hold is null)
        {
            return ServiceResult<HoldResponse>.Fail("Hold not found.", 404);
        }

        if (!isStaff && (!currentUserId.HasValue || hold.Member?.UserId != currentUserId.Value))
        {
            return ServiceResult<HoldResponse>.Fail("You can only cancel your own holds.", 403);
        }

        if (hold.Status is not (HoldStatus.Waiting or HoldStatus.ReadyForPickup))
        {
            return ServiceResult<HoldResponse>.Fail($"Hold in status '{hold.Status}' cannot be cancelled.", 409);
        }

        var assignedCopy = hold.AssignedBookCopy;
        hold.Status = HoldStatus.Cancelled;
        hold.AssignedBookCopyId = null;
        hold.RowVersion = Guid.NewGuid().ToByteArray();

        if (assignedCopy is not null && assignedCopy.Status == CopyStatus.OnHold)
        {
            var reassigned = await AssignReturnedCopyAsync(assignedCopy, ct);
            if (!reassigned)
            {
                assignedCopy.Status = CopyStatus.Available;
                assignedCopy.RowVersion = Guid.NewGuid().ToByteArray();
            }
        }

        await db.SaveChangesAsync(ct);
        return ServiceResult<HoldResponse>.Ok(ToResponse(hold, null));
    }

    public async Task<ServiceResult<PagedResult<HoldResponse>>> SearchAsync(
        Guid? memberId,
        HoldStatus? status,
        int page = 1,
        int pageSize = 20,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = db.Holds.AsNoTracking();
        if (memberId.HasValue) query = query.Where(h => h.MemberId == memberId.Value);
        if (status.HasValue) query = query.Where(h => h.Status == status.Value);

        var totalCount = await query.CountAsync(ct);
        var items = await query
            .OrderBy(h => h.PlacedOnUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(h => new HoldResponse(
                h.Id,
                h.BookId,
                h.Book != null ? h.Book.Title : string.Empty,
                h.MemberId,
                h.Member != null ? (h.Member.FirstName + " " + h.Member.LastName).Trim() : string.Empty,
                h.PlacedOnUtc,
                h.Status,
                null,
                h.AssignedBookCopyId,
                h.AssignedBookCopy != null ? h.AssignedBookCopy.Barcode : null,
                h.ReadyOnUtc,
                h.ExpiresOnUtc))
            .ToListAsync(ct);

        return ServiceResult<PagedResult<HoldResponse>>.Ok(new PagedResult<HoldResponse>(items, totalCount, page, pageSize));
    }

    public async Task<ServiceResult<PagedResult<HoldResponse>>> SearchForCallerAsync(
        Guid? memberId,
        HoldStatus? status,
        Guid? currentUserId,
        bool isStaff,
        int page = 1,
        int pageSize = 20,
        CancellationToken ct = default)
    {
        if (!isStaff)
        {
            if (!currentUserId.HasValue)
            {
                return ServiceResult<PagedResult<HoldResponse>>.Fail("Unauthorized.", 401);
            }

            var profile = await memberService.GetOwnProfileAsync(currentUserId.Value, ct);
            if (!profile.Succeeded)
            {
                return ServiceResult<PagedResult<HoldResponse>>.Ok(new PagedResult<HoldResponse>([], 0, page, pageSize));
            }

            memberId = profile.Data!.Id;
        }

        return await SearchAsync(memberId, status, page, pageSize, ct);
    }

    public async Task<ServiceResult<PagedResult<HoldResponse>>> GetHoldsForMemberAsync(
        Guid memberId,
        int page = 1,
        int pageSize = 20,
        CancellationToken ct = default)
    {
        var exists = await db.Members.AsNoTracking().AnyAsync(m => m.Id == memberId, ct);
        if (!exists)
        {
            return ServiceResult<PagedResult<HoldResponse>>.Fail("Member not found.", 404);
        }

        return await SearchAsync(memberId, null, page, pageSize, ct);
    }

    public async Task<ServiceResult<IReadOnlyList<HoldResponse>>> GetQueueForBookAsync(Guid bookId, CancellationToken ct = default)
    {
        var bookExists = await db.Books.AsNoTracking().AnyAsync(b => b.Id == bookId, ct);
        if (!bookExists)
        {
            return ServiceResult<IReadOnlyList<HoldResponse>>.Fail("Book not found.", 404);
        }

        var holds = await db.Holds
            .AsNoTracking()
            .Include(h => h.Book)
            .Include(h => h.Member)
            .Include(h => h.AssignedBookCopy)
            .Where(h => h.BookId == bookId && (h.Status == HoldStatus.Waiting || h.Status == HoldStatus.ReadyForPickup))
            .OrderBy(h => h.PlacedOnUtc)
            .ToListAsync(ct);

        var pos = 1;
        var list = holds.Select(h => ToResponse(h, h.Status == HoldStatus.Waiting ? pos++ : null)).ToList();
        return ServiceResult<IReadOnlyList<HoldResponse>>.Ok(list);
    }

    public async Task<bool> AssignReturnedCopyAsync(BookCopy copy, CancellationToken ct = default)
    {
        var waitingHolds = await db.Holds
            .Where(h => h.BookId == copy.BookId && h.Status == HoldStatus.Waiting)
            .OrderBy(h => h.PlacedOnUtc)
            .ToListAsync(ct);

        foreach (var hold in waitingHolds)
        {
            if (!await memberService.IsEligibleToBorrowAsync(hold.MemberId, ct))
            {
                continue;
            }

            var now = DateTime.UtcNow;
            hold.Status = HoldStatus.ReadyForPickup;
            hold.AssignedBookCopyId = copy.Id;
            hold.ReadyOnUtc = now;
            hold.ExpiresOnUtc = now.AddDays(_options.PickupWindowDays);
            hold.RowVersion = Guid.NewGuid().ToByteArray();

            copy.Status = CopyStatus.OnHold;
            copy.RowVersion = Guid.NewGuid().ToByteArray();

            // TODO (Notifications module): notify member that hold is ready for pickup
            return true;
        }

        return false;
    }

    public async Task<int> ExpireOverdueHoldsAsync(CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;
        var expiredHolds = await db.Holds
            .Include(h => h.AssignedBookCopy)
            .Where(h => h.Status == HoldStatus.ReadyForPickup && h.ExpiresOnUtc != null && h.ExpiresOnUtc < now)
            .ToListAsync(ct);

        foreach (var hold in expiredHolds)
        {
            var copy = hold.AssignedBookCopy;
            hold.Status = HoldStatus.Expired;
            hold.AssignedBookCopyId = null;
            hold.RowVersion = Guid.NewGuid().ToByteArray();

            if (copy is not null && copy.Status == CopyStatus.OnHold)
            {
                var reassigned = await AssignReturnedCopyAsync(copy, ct);
                if (!reassigned)
                {
                    copy.Status = CopyStatus.Available;
                    copy.RowVersion = Guid.NewGuid().ToByteArray();
                }
            }
        }

        if (expiredHolds.Count > 0)
        {
            await db.SaveChangesAsync(ct);
        }

        return expiredHolds.Count;
    }

    private static bool IsUniqueViolation(DbUpdateException ex) =>
        ex.InnerException is PostgresException pg && pg.SqlState == PostgresErrorCodes.UniqueViolation;

    private static HoldResponse ToResponse(Hold h, int? queuePosition) => new(
        h.Id,
        h.BookId,
        h.Book?.Title ?? string.Empty,
        h.MemberId,
        h.Member is not null ? $"{h.Member.FirstName} {h.Member.LastName}".Trim() : string.Empty,
        h.PlacedOnUtc,
        h.Status,
        queuePosition,
        h.AssignedBookCopyId,
        h.AssignedBookCopy?.Barcode,
        h.ReadyOnUtc,
        h.ExpiresOnUtc);
}
