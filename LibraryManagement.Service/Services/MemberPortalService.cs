using System.Security.Cryptography;
using System.Text.RegularExpressions;
using LibraryManagement.Core.Entities;
using LibraryManagement.Core.Enums;
using LibraryManagement.Core.Interfaces;
using LibraryManagement.Repository.Data;
using LibraryManagement.Service.Interfaces;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace LibraryManagement.Service.Services;

public partial class MemberPortalService(
    LibraryDbContext db,
    ITenantContext tenantContext,
    ICirculationService circulationService,
    ILogger<MemberPortalService> logger) : IMemberPortalService
{
    [GeneratedRegex(@"^[0-9\s\-\+\(\)]{7,20}$")]
    private static partial Regex PhoneRegex();

    public async Task<ServiceResult<MemberSummaryResponse>> GetSummaryAsync(Guid userId, CancellationToken ct = default)
    {
        var member = await db.Members.AsNoTracking().FirstOrDefaultAsync(m => m.UserId == userId, ct);
        if (member is null) return ServiceResult<MemberSummaryResponse>.Fail("Member profile not found.", 404);

        var activeBorrows = await db.Loans.AsNoTracking()
            .CountAsync(l => l.MemberId == member.Id && l.Status == LoanStatus.Open, ct);

        var activeHolds = await db.Holds.AsNoTracking()
            .CountAsync(h => h.MemberId == member.Id && (h.Status == HoldStatus.Waiting || h.Status == HoldStatus.ReadyForPickup), ct);

        var unpaidFines = await db.Fines.AsNoTracking()
            .Where(f => f.MemberId == member.Id && (f.Status == FineStatus.Unpaid || f.Status == FineStatus.PartiallyPaid))
            .Select(f => f.Amount - f.PaidAmount)
            .ToListAsync(ct);

        return ServiceResult<MemberSummaryResponse>.Ok(new MemberSummaryResponse(
            member.Id,
            member.MembershipId,
            $"{member.FirstName} {member.LastName}".Trim(),
            member.Email,
            member.Phone,
            member.Status,
            member.ExpiresOnUtc,
            activeBorrows,
            activeHolds,
            unpaidFines.Count,
            unpaidFines.Sum()));
    }

    public async Task<ServiceResult<PagedResult<LoanResponse>>> GetHistoryAsync(
        Guid userId, int page = 1, int pageSize = 20, CancellationToken ct = default)
    {
        var member = await db.Members.AsNoTracking().FirstOrDefaultAsync(m => m.UserId == userId, ct);
        if (member is null) return ServiceResult<PagedResult<LoanResponse>>.Fail("Member profile not found.", 404);

        var cutoff = DateTime.UtcNow.AddDays(-90);
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = db.Loans.AsNoTracking()
            .Include(l => l.BookCopy)!.ThenInclude(c => c!.Book)
            .Include(l => l.Member)
            .Where(l => l.MemberId == member.Id && l.IssuedOnUtc >= cutoff);

        var policyResult = await circulationService.GetPolicyAsync(ct);
        var dailyRate = policyResult.Data?.DailyOverdueRate ?? 5.00m;
        var graceDays = policyResult.Data?.GracePeriodDays ?? 0;

        var total = await query.CountAsync(ct);
        var rawItems = await query
            .OrderByDescending(l => l.IssuedOnUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        var items = rawItems.Select(l =>
        {
            var effectiveDate = (l.ReturnedOnUtc ?? DateTime.UtcNow).Date;
            var overdueDays = Math.Max(0, (effectiveDate - l.DueOnUtc.Date.AddDays(graceDays)).Days);
            var fineAccum = overdueDays > 0 ? Math.Round(overdueDays * dailyRate, 2) : 0m;
            return new LoanResponse(
                l.Id,
                l.BookCopyId,
                l.BookCopy != null ? l.BookCopy.Barcode : string.Empty,
                l.BookCopy != null && l.BookCopy.Book != null ? l.BookCopy.Book.Title : string.Empty,
                l.MemberId,
                l.Member != null ? $"{l.Member.FirstName} {l.Member.LastName}".Trim() : string.Empty,
                l.IssuedOnUtc,
                l.DueOnUtc,
                l.ReturnedOnUtc,
                l.RenewalCount,
                l.Status,
                overdueDays,
                fineAccum,
                "INR");
        }).ToList();

        return ServiceResult<PagedResult<LoanResponse>>.Ok(new PagedResult<LoanResponse>(items, total, page, pageSize));
    }

    public async Task<ServiceResult<IReadOnlyList<NoticeDto>>> GetNoticesAsync(Guid userId, CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is not Guid tenantId)
            return ServiceResult<IReadOnlyList<NoticeDto>>.Fail("Tenant context is missing.", 400);

        var member = await db.Members.AsNoTracking().FirstOrDefaultAsync(m => m.UserId == userId, ct);
        if (member is null) return ServiceResult<IReadOnlyList<NoticeDto>>.Fail("Member profile not found.", 404);

        // Build desired notices from current live data
        var desired = new Dictionary<string, (string Kind, string Message)>();

        var readyHolds = await db.Holds.AsNoTracking()
            .Include(h => h.Book)
            .Where(h => h.MemberId == member.Id && h.Status == HoldStatus.ReadyForPickup)
            .ToListAsync(ct);

        foreach (var h in readyHolds)
        {
            var title = h.Book?.Title ?? "Your requested book";
            desired[$"hold-ready:{h.Id}"] = ("HoldReady", $"\"{title}\" is ready for pickup.");
        }

        var unpaidCount = await db.Fines.AsNoTracking()
            .CountAsync(f => f.MemberId == member.Id && (f.Status == FineStatus.Unpaid || f.Status == FineStatus.PartiallyPaid), ct);

        if (unpaidCount > 0)
        {
            desired[$"unpaid-fines:{member.Id}"] = ("UnpaidFines", $"You have {unpaidCount} unpaid fine(s) on your account.");
        }

        var existing = await db.Notices.Where(n => n.MemberId == member.Id).ToListAsync(ct);

        // Remove stale notices that no longer apply
        var toRemove = existing.Where(n => !desired.ContainsKey(n.SourceKey)).ToList();
        if (toRemove.Count > 0) db.Notices.RemoveRange(toRemove);

        // Add new notices
        var existingKeys = existing.Select(n => n.SourceKey).ToHashSet();
        foreach (var (key, val) in desired)
        {
            if (!existingKeys.Contains(key))
            {
                db.Notices.Add(new Notice
                {
                    Id = Guid.NewGuid(),
                    TenantId = tenantId,
                    MemberId = member.Id,
                    Kind = val.Kind,
                    SourceKey = key,
                    Message = val.Message,
                    CreatedOnUtc = DateTime.UtcNow
                });
            }
        }

        await db.SaveChangesAsync(ct);

        var current = await db.Notices.AsNoTracking()
            .Where(n => n.MemberId == member.Id)
            .OrderByDescending(n => n.CreatedOnUtc)
            .Select(n => new NoticeDto(n.Id, n.Kind, n.Message, n.CreatedOnUtc))
            .ToListAsync(ct);

        return ServiceResult<IReadOnlyList<NoticeDto>>.Ok(current);
    }

    public async Task<ServiceResult<IReadOnlyList<AnnouncementDto>>> GetAnnouncementsAsync(CancellationToken ct = default)
    {
        var nowUtc = DateTime.UtcNow;
        var list = await db.Announcements.AsNoTracking()
            .Where(a => a.ExpiresOnUtc == null || a.ExpiresOnUtc > nowUtc)
            .OrderByDescending(a => a.CreatedOnUtc)
            .Take(20)
            .Select(a => new AnnouncementDto(a.Id, a.Title, a.Body, a.CreatedByName, a.CreatedOnUtc, a.ExpiresOnUtc))
            .ToListAsync(ct);

        return ServiceResult<IReadOnlyList<AnnouncementDto>>.Ok(list);
    }

    public async Task<ServiceResult<AnnouncementDto>> CreateAnnouncementAsync(
        CreateAnnouncementRequest request, Guid userId, string userName, CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is not Guid tenantId)
            return ServiceResult<AnnouncementDto>.Fail("Tenant context is missing.", 400);

        var now = DateTime.UtcNow;
        var days = Math.Clamp(request.DurationDays, 1, 7);
        var entity = new Announcement
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            Title = request.Title.Trim(),
            Body = request.Body.Trim(),
            CreatedByUserId = userId,
            CreatedByName = string.IsNullOrWhiteSpace(userName) ? "Librarian" : userName,
            CreatedOnUtc = now,
            ExpiresOnUtc = now.AddDays(days)
        };

        db.Announcements.Add(entity);
        await db.SaveChangesAsync(ct);

        return ServiceResult<AnnouncementDto>.Ok(
            new AnnouncementDto(entity.Id, entity.Title, entity.Body, entity.CreatedByName, entity.CreatedOnUtc, entity.ExpiresOnUtc), 201);
    }

    public async Task<ServiceResult<bool>> DeleteAnnouncementAsync(Guid id, CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is null)
            return ServiceResult<bool>.Fail("Tenant context is missing.", 400);

        var entity = await db.Announcements.FirstOrDefaultAsync(a => a.Id == id, ct);
        if (entity is null)
            return ServiceResult<bool>.Fail("Announcement not found.", 404);

        db.Announcements.Remove(entity);
        await db.SaveChangesAsync(ct);
        return ServiceResult<bool>.Ok(true);
    }

    public async Task<ServiceResult<string>> RequestProfileOtpAsync(
        Guid userId, RequestProfileOtpRequest request, CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is not Guid tenantId)
            return ServiceResult<string>.Fail("Tenant context is missing.", 400);

        var member = await db.Members.AsNoTracking().FirstOrDefaultAsync(m => m.UserId == userId, ct);
        if (member is null) return ServiceResult<string>.Fail("Member profile not found.", 404);

        if (!string.IsNullOrWhiteSpace(request.Phone) && !PhoneRegex().IsMatch(request.Phone.Trim()))
        {
            return ServiceResult<string>.Fail("Phone number must contain 7 to 20 digits (no letters).", 400);
        }

        if (string.IsNullOrWhiteSpace(request.Email) && string.IsNullOrWhiteSpace(request.Phone))
        {
            return ServiceResult<string>.Fail("Provide a new email or phone number to verify.", 400);
        }

        var code = RandomNumberGenerator.GetInt32(100000, 999999).ToString();
        var otp = new ProfileOtp
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            MemberId = member.Id,
            Code = code,
            PendingEmail = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim(),
            PendingPhone = string.IsNullOrWhiteSpace(request.Phone) ? null : request.Phone.Trim(),
            ExpiresOnUtc = DateTime.UtcNow.AddMinutes(10),
            Used = false
        };

        db.ProfileOtps.Add(otp);
        await db.SaveChangesAsync(ct);

        // TODO (Notification delivery): Send OTP via email/SMS provider
        logger.LogInformation("DEV PROFILE OTP for member {MemberId} ({Email}): {OtpCode}", member.Id, member.Email, code);

        return ServiceResult<string>.Ok($"OTP sent (check server console in Development): {code}");
    }

    public async Task<ServiceResult<MemberResponse>> VerifyProfileUpdateAsync(
        Guid userId, VerifyProfileOtpRequest request, CancellationToken ct = default)
    {
        var member = await db.Members.FirstOrDefaultAsync(m => m.UserId == userId, ct);
        if (member is null) return ServiceResult<MemberResponse>.Fail("Member profile not found.", 404);

        var otp = await db.ProfileOtps
            .Where(o => o.MemberId == member.Id && !o.Used && o.Code == request.Code.Trim() && o.ExpiresOnUtc >= DateTime.UtcNow)
            .OrderByDescending(o => o.ExpiresOnUtc)
            .FirstOrDefaultAsync(ct);

        if (otp is null)
        {
            return ServiceResult<MemberResponse>.Fail("Invalid or expired OTP code.", 400);
        }

        otp.Used = true;
        if (!string.IsNullOrWhiteSpace(otp.PendingEmail)) member.Email = otp.PendingEmail;
        if (!string.IsNullOrWhiteSpace(otp.PendingPhone)) member.Phone = otp.PendingPhone;
        if (!string.IsNullOrWhiteSpace(request.FirstName)) member.FirstName = request.FirstName.Trim();
        if (!string.IsNullOrWhiteSpace(request.LastName)) member.LastName = request.LastName.Trim();
        member.UpdatedAtUtc = DateTime.UtcNow;

        await db.SaveChangesAsync(ct);

        return ServiceResult<MemberResponse>.Ok(new MemberResponse(
            member.Id, member.UserId, member.MembershipId, member.FirstName, member.LastName,
            member.Email, member.Phone, member.Status, member.JoinedOnUtc, member.ExpiresOnUtc,
            member.CreatedAtUtc, member.UpdatedAtUtc));
    }

    public async Task<ServiceResult<RenewalRequestDto>> RequestRenewalAsync(
        Guid userId, Guid loanId, CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is not Guid tenantId)
            return ServiceResult<RenewalRequestDto>.Fail("Tenant context is missing.", 400);

        var member = await db.Members.AsNoTracking().FirstOrDefaultAsync(m => m.UserId == userId, ct);
        if (member is null) return ServiceResult<RenewalRequestDto>.Fail("Member profile not found.", 404);

        var loan = await db.Loans.AsNoTracking()
            .Include(l => l.BookCopy)!.ThenInclude(c => c!.Book)
            .FirstOrDefaultAsync(l => l.Id == loanId && l.MemberId == member.Id, ct);

        if (loan is null) return ServiceResult<RenewalRequestDto>.Fail("Borrow record not found.", 404);
        if (loan.Status != LoanStatus.Open) return ServiceResult<RenewalRequestDto>.Fail("Only active borrows can be renewed.", 409);

        var alreadyPending = await db.RenewalRequests.AsNoTracking()
            .AnyAsync(r => r.LoanId == loanId && r.Status == "Pending", ct);
        if (alreadyPending) return ServiceResult<RenewalRequestDto>.Fail("A renewal request is already pending for this borrow.", 409);

        var req = new RenewalRequest
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            LoanId = loanId,
            MemberId = member.Id,
            Status = "Pending",
            RequestedOnUtc = DateTime.UtcNow
        };

        db.RenewalRequests.Add(req);
        await db.SaveChangesAsync(ct);

        return ServiceResult<RenewalRequestDto>.Ok(new RenewalRequestDto(
            req.Id, req.LoanId,
            loan.BookCopy?.Book?.Title ?? string.Empty,
            loan.BookCopy?.Barcode ?? string.Empty,
            member.Id, $"{member.FirstName} {member.LastName}".Trim(),
            req.Status, req.RequestedOnUtc), 201);
    }

    public async Task<ServiceResult<IReadOnlyList<RenewalRequestDto>>> GetPendingRenewalsAsync(CancellationToken ct = default)
    {
        var items = (await db.RenewalRequests.AsNoTracking()
            .Where(r => r.Status == "Pending")
            .Join(db.Loans.AsNoTracking().Include(l => l.BookCopy)!.ThenInclude(c => c!.Book).Include(l => l.Member),
                r => r.LoanId, l => l.Id,
                (r, l) => new RenewalRequestDto(
                    r.Id, r.LoanId,
                    l.BookCopy != null && l.BookCopy.Book != null ? l.BookCopy.Book.Title : string.Empty,
                    l.BookCopy != null ? l.BookCopy.Barcode : string.Empty,
                    r.MemberId,
                    l.Member != null ? $"{l.Member.FirstName} {l.Member.LastName}".Trim() : string.Empty,
                    r.Status, r.RequestedOnUtc))
            .ToListAsync(ct))
            .OrderBy(r => r.RequestedOnUtc)
            .ToList();

        return ServiceResult<IReadOnlyList<RenewalRequestDto>>.Ok(items);
    }

    public async Task<ServiceResult<RenewalRequestDto>> ReviewRenewalAsync(
        Guid requestId, bool approve, Guid reviewerUserId, CancellationToken ct = default)
    {
        var req = await db.RenewalRequests.FirstOrDefaultAsync(r => r.Id == requestId, ct);
        if (req is null) return ServiceResult<RenewalRequestDto>.Fail("Renewal request not found.", 404);
        if (req.Status != "Pending") return ServiceResult<RenewalRequestDto>.Fail("Renewal request has already been reviewed.", 409);

        if (approve)
        {
            var renewResult = await circulationService.RenewAsync(req.LoanId, null, ct);
            if (!renewResult.Succeeded)
            {
                return ServiceResult<RenewalRequestDto>.Fail(renewResult.Error ?? "Could not renew borrow.", renewResult.StatusCode);
            }
        }

        req.Status = approve ? "Approved" : "Rejected";
        req.ReviewedOnUtc = DateTime.UtcNow;
        req.ReviewedByUserId = reviewerUserId;
        await db.SaveChangesAsync(ct);

        return ServiceResult<RenewalRequestDto>.Ok(new RenewalRequestDto(
            req.Id, req.LoanId, string.Empty, string.Empty, req.MemberId, string.Empty, req.Status, req.RequestedOnUtc));
    }
}
