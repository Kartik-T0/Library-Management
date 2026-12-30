using System.Globalization;
using LibraryManagement.Core.Enums;
using LibraryManagement.Core.Helpers;
using LibraryManagement.Core.Interfaces;
using LibraryManagement.Repository.Data;
using LibraryManagement.Service.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Service.Services;

public class ReportService(
    LibraryDbContext db,
    ITenantContext tenantContext) : IReportService
{
    private const int IstOffsetMinutes = 330; // IST = UTC+05:30 (no DST)
    private static readonly TimeSpan IstOffset = TimeSpan.FromMinutes(IstOffsetMinutes);

    public async Task<ServiceResult<IReadOnlyList<MonthlyCountRow>>> GetBorrowsPerMonthAsync(
        DateOnly? from,
        DateOnly? to,
        string? category,
        CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is null)
        {
            return ServiceResult<IReadOnlyList<MonthlyCountRow>>.Fail("Tenant context is missing.", 400);
        }

        if (!TryResolveMonthRange(from, to, out var fromDate, out var toDate, out var fromUtc, out var toUtcExclusive, out var error))
        {
            return ServiceResult<IReadOnlyList<MonthlyCountRow>>.Fail(error!, 400);
        }

        var query = db.Loans
            .AsNoTracking()
            .Where(l => l.IssuedOnUtc >= fromUtc && l.IssuedOnUtc < toUtcExclusive);

        if (!string.IsNullOrWhiteSpace(category))
        {
            var cat = category.Trim().ToLower();
            query = query.Where(l => l.BookCopy != null && l.BookCopy.Book != null && l.BookCopy.Book.Category.ToLower() == cat);
        }

        var granularity = GetGranularity(fromDate, toDate);
        if (granularity == BucketGranularity.Day || granularity == BucketGranularity.Week)
        {
            var dailyRows = await query
                .GroupBy(l => new
                {
                    Year = l.IssuedOnUtc.AddMinutes(IstOffsetMinutes).Year,
                    Month = l.IssuedOnUtc.AddMinutes(IstOffsetMinutes).Month,
                    Day = l.IssuedOnUtc.AddMinutes(IstOffsetMinutes).Day
                })
                .Select(g => new { g.Key.Year, g.Key.Month, g.Key.Day, Count = g.Count() })
                .ToListAsync(ct);

            var byDay = dailyRows.ToDictionary(r => new DateOnly(r.Year, r.Month, r.Day), r => r.Count);
            var buckets = granularity == BucketGranularity.Day
                ? BuildDailyCountBuckets(fromDate, toDate, byDay)
                : BuildWeeklyCountBuckets(fromDate, toDate, byDay);
            return ServiceResult<IReadOnlyList<MonthlyCountRow>>.Ok(buckets);
        }

        var rows = await query
            .GroupBy(l => new
            {
                Year = l.IssuedOnUtc.AddMinutes(IstOffsetMinutes).Year,
                Month = l.IssuedOnUtc.AddMinutes(IstOffsetMinutes).Month
            })
            .Select(g => new
            {
                g.Key.Year,
                g.Key.Month,
                Count = g.Count()
            })
            .ToListAsync(ct);

        var byMonth = rows.ToDictionary(r => (r.Year, r.Month), r => r.Count);
        return ServiceResult<IReadOnlyList<MonthlyCountRow>>.Ok(BuildMonthlyCountBuckets(fromDate, toDate, byMonth));
    }

    public async Task<ServiceResult<IReadOnlyList<MostBorrowedTitleRow>>> GetMostBorrowedTitlesAsync(
        string? period,
        DateOnly? from,
        DateOnly? to,
        string? category,
        int limit = 10,
        CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is null)
        {
            return ServiceResult<IReadOnlyList<MostBorrowedTitleRow>>.Fail("Tenant context is missing.", 400);
        }

        if (limit <= 0 || limit > 100)
        {
            return ServiceResult<IReadOnlyList<MostBorrowedTitleRow>>.Fail("Limit must be between 1 and 100.", 400);
        }

        var query = db.Loans.AsNoTracking();

        if (from.HasValue || to.HasValue)
        {
            var todayIst = TodayIst();
            var effectiveTo = to ?? todayIst;
            var effectiveFrom = from ?? effectiveTo.AddMonths(-1);
            if (effectiveFrom > effectiveTo)
            {
                return ServiceResult<IReadOnlyList<MostBorrowedTitleRow>>.Fail("Invalid date range: 'from' must be on or before 'to'.", 400);
            }

            var fromUtc = ToUtcStartOfIstDay(effectiveFrom);
            var toUtcExclusive = ToUtcStartOfIstDay(effectiveTo.AddDays(1));
            query = query.Where(l => l.IssuedOnUtc >= fromUtc && l.IssuedOnUtc < toUtcExclusive);
        }
        else
        {
            var normalizedPeriod = string.IsNullOrWhiteSpace(period) ? "1m" : period.Trim().ToLowerInvariant();
            if (normalizedPeriod is not ("1m" or "6m" or "1y" or "all"))
            {
                return ServiceResult<IReadOnlyList<MostBorrowedTitleRow>>.Fail("Invalid period. Allowed values: 1m, 6m, 1y, all.", 400);
            }

            var todayIst = TodayIst();
            DateOnly? periodStart = normalizedPeriod switch
            {
                "1m" => todayIst.AddMonths(-1),
                "6m" => todayIst.AddMonths(-6),
                "1y" => todayIst.AddYears(-1),
                _ => null
            };

            if (periodStart.HasValue)
            {
                var fromUtc = ToUtcStartOfIstDay(periodStart.Value);
                var toUtcExclusive = ToUtcStartOfIstDay(todayIst.AddDays(1));
                query = query.Where(l => l.IssuedOnUtc >= fromUtc && l.IssuedOnUtc < toUtcExclusive);
            }
        }

        if (!string.IsNullOrWhiteSpace(category))
        {
            var cat = category.Trim().ToLower();
            query = query.Where(l => l.BookCopy != null && l.BookCopy.Book != null && l.BookCopy.Book.Category.ToLower() == cat);
        }

        var rows = await query
            .Where(l => l.BookCopy != null && l.BookCopy.Book != null)
            .GroupBy(l => new
            {
                BookId = l.BookCopy!.Book!.Id,
                l.BookCopy.Book.Title,
                l.BookCopy.Book.Author,
                l.BookCopy.Book.Isbn,
                l.BookCopy.Book.Category
            })
            .Select(g => new
            {
                g.Key.BookId,
                g.Key.Title,
                g.Key.Author,
                g.Key.Isbn,
                g.Key.Category,
                BorrowCount = g.Count()
            })
            .OrderByDescending(r => r.BorrowCount)
            .ThenBy(r => r.Title)
            .Take(limit)
            .ToListAsync(ct);

        var result = rows
            .Select(r => new MostBorrowedTitleRow(r.BookId, r.Title, r.Author, r.Isbn, r.Category, r.BorrowCount))
            .ToList();

        return ServiceResult<IReadOnlyList<MostBorrowedTitleRow>>.Ok(result);
    }

    public async Task<ServiceResult<IReadOnlyList<OverdueByMemberRow>>> GetOverdueByMemberAsync(
        CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is null)
        {
            return ServiceResult<IReadOnlyList<OverdueByMemberRow>>.Fail("Tenant context is missing.", 400);
        }

        var nowUtc = DateTime.UtcNow;

        var rows = await db.Loans
            .AsNoTracking()
            .Where(l => l.Status == LoanStatus.Open && l.DueOnUtc < nowUtc && l.Member != null)
            .GroupBy(l => new
            {
                l.MemberId,
                l.Member!.MembershipId,
                l.Member.FirstName,
                l.Member.LastName,
                l.Member.Email
            })
            .Select(g => new
            {
                g.Key.MemberId,
                g.Key.MembershipId,
                g.Key.FirstName,
                g.Key.LastName,
                g.Key.Email,
                OverdueCount = g.Count(),
                EarliestDueOnUtc = g.Min(l => l.DueOnUtc)
            })
            .OrderByDescending(r => r.OverdueCount)
            .ThenBy(r => r.EarliestDueOnUtc)
            .ToListAsync(ct);

        var result = rows
            .Select(r => new OverdueByMemberRow(
                r.MemberId,
                r.MembershipId,
                $"{r.FirstName} {r.LastName}",
                r.Email,
                r.OverdueCount,
                r.EarliestDueOnUtc))
            .ToList();

        return ServiceResult<IReadOnlyList<OverdueByMemberRow>>.Ok(result);
    }

    public async Task<ServiceResult<IReadOnlyList<FinesCollectedMonthRow>>> GetFinesCollectedPerMonthAsync(
        DateOnly? from,
        DateOnly? to,
        CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is null)
        {
            return ServiceResult<IReadOnlyList<FinesCollectedMonthRow>>.Fail("Tenant context is missing.", 400);
        }

        if (!TryResolveMonthRange(from, to, out var fromDate, out var toDate, out var fromUtc, out var toUtcExclusive, out var error))
        {
            return ServiceResult<IReadOnlyList<FinesCollectedMonthRow>>.Fail(error!, 400);
        }

        var baseQuery = db.Fines
            .AsNoTracking()
            .Where(f => f.PaidAmount > 0 && f.Status != FineStatus.Waived)
            .Where(f => (f.ResolvedOnUtc ?? f.CreatedOnUtc) >= fromUtc && (f.ResolvedOnUtc ?? f.CreatedOnUtc) < toUtcExclusive);

        var granularity = GetGranularity(fromDate, toDate);
        if (granularity == BucketGranularity.Day || granularity == BucketGranularity.Week)
        {
            var dailyRows = await baseQuery
                .GroupBy(f => new
                {
                    Year = (f.ResolvedOnUtc ?? f.CreatedOnUtc).AddMinutes(IstOffsetMinutes).Year,
                    Month = (f.ResolvedOnUtc ?? f.CreatedOnUtc).AddMinutes(IstOffsetMinutes).Month,
                    Day = (f.ResolvedOnUtc ?? f.CreatedOnUtc).AddMinutes(IstOffsetMinutes).Day
                })
                .Select(g => new
                {
                    g.Key.Year,
                    g.Key.Month,
                    g.Key.Day,
                    FineCount = g.Count(),
                    TotalAmount = g.Sum(f => f.PaidAmount)
                })
                .ToListAsync(ct);

            var byDay = dailyRows.ToDictionary(r => new DateOnly(r.Year, r.Month, r.Day), r => (r.FineCount, r.TotalAmount));
            var buckets = granularity == BucketGranularity.Day
                ? BuildDailyFineBuckets(fromDate, toDate, byDay)
                : BuildWeeklyFineBuckets(fromDate, toDate, byDay);
            return ServiceResult<IReadOnlyList<FinesCollectedMonthRow>>.Ok(buckets);
        }

        var rows = await baseQuery
            .GroupBy(f => new
            {
                Year = (f.ResolvedOnUtc ?? f.CreatedOnUtc).AddMinutes(IstOffsetMinutes).Year,
                Month = (f.ResolvedOnUtc ?? f.CreatedOnUtc).AddMinutes(IstOffsetMinutes).Month
            })
            .Select(g => new
            {
                g.Key.Year,
                g.Key.Month,
                FineCount = g.Count(),
                TotalAmount = g.Sum(f => f.PaidAmount)
            })
            .ToListAsync(ct);

        var byMonth = rows.ToDictionary(r => (r.Year, r.Month), r => (r.FineCount, r.TotalAmount));
        return ServiceResult<IReadOnlyList<FinesCollectedMonthRow>>.Ok(BuildMonthlyFineBuckets(fromDate, toDate, byMonth));
    }

    public async Task<ServiceResult<IReadOnlyList<MonthlyCountRow>>> GetNewMembersPerMonthAsync(
        DateOnly? from,
        DateOnly? to,
        CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is null)
        {
            return ServiceResult<IReadOnlyList<MonthlyCountRow>>.Fail("Tenant context is missing.", 400);
        }

        if (!TryResolveMonthRange(from, to, out var fromDate, out var toDate, out var fromUtc, out var toUtcExclusive, out var error))
        {
            return ServiceResult<IReadOnlyList<MonthlyCountRow>>.Fail(error!, 400);
        }

        var baseQuery = db.Members
            .AsNoTracking()
            .Where(m => m.JoinedOnUtc >= fromUtc && m.JoinedOnUtc < toUtcExclusive);

        var granularity = GetGranularity(fromDate, toDate);
        if (granularity == BucketGranularity.Day || granularity == BucketGranularity.Week)
        {
            var dailyRows = await baseQuery
                .GroupBy(m => new
                {
                    Year = m.JoinedOnUtc.AddMinutes(IstOffsetMinutes).Year,
                    Month = m.JoinedOnUtc.AddMinutes(IstOffsetMinutes).Month,
                    Day = m.JoinedOnUtc.AddMinutes(IstOffsetMinutes).Day
                })
                .Select(g => new { g.Key.Year, g.Key.Month, g.Key.Day, Count = g.Count() })
                .ToListAsync(ct);

            var byDay = dailyRows.ToDictionary(r => new DateOnly(r.Year, r.Month, r.Day), r => r.Count);
            var buckets = granularity == BucketGranularity.Day
                ? BuildDailyCountBuckets(fromDate, toDate, byDay)
                : BuildWeeklyCountBuckets(fromDate, toDate, byDay);
            return ServiceResult<IReadOnlyList<MonthlyCountRow>>.Ok(buckets);
        }

        var rows = await baseQuery
            .GroupBy(m => new
            {
                Year = m.JoinedOnUtc.AddMinutes(IstOffsetMinutes).Year,
                Month = m.JoinedOnUtc.AddMinutes(IstOffsetMinutes).Month
            })
            .Select(g => new
            {
                g.Key.Year,
                g.Key.Month,
                Count = g.Count()
            })
            .ToListAsync(ct);

        var byMonth = rows.ToDictionary(r => (r.Year, r.Month), r => r.Count);
        return ServiceResult<IReadOnlyList<MonthlyCountRow>>.Ok(BuildMonthlyCountBuckets(fromDate, toDate, byMonth));
    }

    private static DateOnly TodayIst() => DateOnly.FromDateTime(DateTime.UtcNow + IstOffset);

    private static DateTime ToUtcStartOfIstDay(DateOnly date)
    {
        var istMidnight = new DateTime(date.Year, date.Month, date.Day, 0, 0, 0, DateTimeKind.Unspecified);
        return DateTime.SpecifyKind(istMidnight - IstOffset, DateTimeKind.Utc);
    }

    private enum BucketGranularity { Day, Week, Month }

    private static BucketGranularity GetGranularity(DateOnly from, DateOnly to)
    {
        var days = to.DayNumber - from.DayNumber + 1;
        if (days <= 45) return BucketGranularity.Day;
        if (days <= 200) return BucketGranularity.Week;
        return BucketGranularity.Month;
    }

    private static List<MonthlyCountRow> BuildDailyCountBuckets(
        DateOnly from,
        DateOnly to,
        Dictionary<DateOnly, int> byDay)
    {
        var list = new List<MonthlyCountRow>();
        for (var d = from; d <= to; d = d.AddDays(1))
        {
            byDay.TryGetValue(d, out var count);
            list.Add(new MonthlyCountRow(d.Year, d.Month, d.ToString("dd MMM", CultureInfo.InvariantCulture), count));
        }
        return list;
    }

    private static List<MonthlyCountRow> BuildWeeklyCountBuckets(
        DateOnly from,
        DateOnly to,
        Dictionary<DateOnly, int> byDay)
    {
        var list = new List<MonthlyCountRow>();
        for (var start = from; start <= to; start = start.AddDays(7))
        {
            var end = start.AddDays(6);
            if (end > to) end = to;
            var sum = 0;
            for (var d = start; d <= end; d = d.AddDays(1))
            {
                if (byDay.TryGetValue(d, out var c)) sum += c;
            }
            var label = $"{start.ToString("dd MMM", CultureInfo.InvariantCulture)}";
            list.Add(new MonthlyCountRow(start.Year, start.Month, label, sum));
        }
        return list;
    }

    private static List<MonthlyCountRow> BuildMonthlyCountBuckets(
        DateOnly from,
        DateOnly to,
        Dictionary<(int Year, int Month), int> byMonth)
    {
        var list = new List<MonthlyCountRow>();
        var cur = new DateOnly(from.Year, from.Month, 1);
        var end = new DateOnly(to.Year, to.Month, 1);
        while (cur <= end)
        {
            byMonth.TryGetValue((cur.Year, cur.Month), out var count);
            list.Add(new MonthlyCountRow(cur.Year, cur.Month, FormatMonthLabel(cur.Year, cur.Month), count));
            cur = cur.AddMonths(1);
        }
        return list;
    }

    private static List<FinesCollectedMonthRow> BuildDailyFineBuckets(
        DateOnly from,
        DateOnly to,
        Dictionary<DateOnly, (int FineCount, decimal TotalAmount)> byDay)
    {
        var list = new List<FinesCollectedMonthRow>();
        for (var d = from; d <= to; d = d.AddDays(1))
        {
            byDay.TryGetValue(d, out var val);
            list.Add(new FinesCollectedMonthRow(d.Year, d.Month, d.ToString("dd MMM", CultureInfo.InvariantCulture), val.FineCount, val.TotalAmount));
        }
        return list;
    }

    private static List<FinesCollectedMonthRow> BuildWeeklyFineBuckets(
        DateOnly from,
        DateOnly to,
        Dictionary<DateOnly, (int FineCount, decimal TotalAmount)> byDay)
    {
        var list = new List<FinesCollectedMonthRow>();
        for (var start = from; start <= to; start = start.AddDays(7))
        {
            var end = start.AddDays(6);
            if (end > to) end = to;
            var count = 0;
            var total = 0m;
            for (var d = start; d <= end; d = d.AddDays(1))
            {
                if (byDay.TryGetValue(d, out var val))
                {
                    count += val.FineCount;
                    total += val.TotalAmount;
                }
            }
            list.Add(new FinesCollectedMonthRow(start.Year, start.Month, start.ToString("dd MMM", CultureInfo.InvariantCulture), count, total));
        }
        return list;
    }

    private static List<FinesCollectedMonthRow> BuildMonthlyFineBuckets(
        DateOnly from,
        DateOnly to,
        Dictionary<(int Year, int Month), (int FineCount, decimal TotalAmount)> byMonth)
    {
        var list = new List<FinesCollectedMonthRow>();
        var cur = new DateOnly(from.Year, from.Month, 1);
        var end = new DateOnly(to.Year, to.Month, 1);
        while (cur <= end)
        {
            byMonth.TryGetValue((cur.Year, cur.Month), out var val);
            list.Add(new FinesCollectedMonthRow(cur.Year, cur.Month, FormatMonthLabel(cur.Year, cur.Month), val.FineCount, val.TotalAmount));
            cur = cur.AddMonths(1);
        }
        return list;
    }

    private static bool TryResolveMonthRange(
        DateOnly? from,
        DateOnly? to,
        out DateOnly effectiveFrom,
        out DateOnly effectiveTo,
        out DateTime fromUtc,
        out DateTime toUtcExclusive,
        out string? error)
    {
        var todayIst = TodayIst();
        effectiveTo = to ?? new DateOnly(todayIst.Year, todayIst.Month, DateTime.DaysInMonth(todayIst.Year, todayIst.Month));
        effectiveFrom = from ?? new DateOnly(effectiveTo.Year, effectiveTo.Month, 1);

        if (effectiveFrom > effectiveTo)
        {
            fromUtc = default;
            toUtcExclusive = default;
            error = "Invalid date range: 'from' must be on or before 'to'.";
            return false;
        }

        fromUtc = ToUtcStartOfIstDay(effectiveFrom);
        toUtcExclusive = ToUtcStartOfIstDay(effectiveTo.AddDays(1));
        error = null;
        return true;
    }

    private static string FormatMonthLabel(int year, int month) =>
        new DateOnly(year, month, 1).ToString("MMM yyyy", CultureInfo.InvariantCulture);

    public byte[] FormatMonthlyCountCsv(IReadOnlyList<MonthlyCountRow> rows) =>
        CsvFormatter.FormatUtf8Bytes(
            ["Year", "Month", "Label", "Count"],
            rows.Select(r => new[]
            {
                r.Year.ToString(CultureInfo.InvariantCulture),
                r.Month.ToString(CultureInfo.InvariantCulture),
                r.Label,
                r.Count.ToString(CultureInfo.InvariantCulture)
            }));

    public byte[] FormatMostBorrowedCsv(IReadOnlyList<MostBorrowedTitleRow> rows) =>
        CsvFormatter.FormatUtf8Bytes(
            ["BookId", "Title", "Author", "Isbn", "Category", "BorrowCount"],
            rows.Select(r => new[]
            {
                r.BookId.ToString(),
                r.Title,
                r.Author,
                r.Isbn,
                r.Category,
                r.BorrowCount.ToString(CultureInfo.InvariantCulture)
            }));

    public byte[] FormatOverdueByMemberCsv(IReadOnlyList<OverdueByMemberRow> rows) =>
        CsvFormatter.FormatUtf8Bytes(
            ["MemberId", "MembershipId", "MemberName", "Email", "OverdueCount", "EarliestDueOnUtc"],
            rows.Select(r => new[]
            {
                r.MemberId.ToString(),
                r.MembershipId,
                r.MemberName,
                r.Email,
                r.OverdueCount.ToString(CultureInfo.InvariantCulture),
                r.EarliestDueOnUtc.ToString("O", CultureInfo.InvariantCulture)
            }));

    public byte[] FormatFinesCollectedCsv(IReadOnlyList<FinesCollectedMonthRow> rows) =>
        CsvFormatter.FormatUtf8Bytes(
            ["Year", "Month", "Label", "FineCount", "TotalAmount"],
            rows.Select(r => new[]
            {
                r.Year.ToString(CultureInfo.InvariantCulture),
                r.Month.ToString(CultureInfo.InvariantCulture),
                r.Label,
                r.FineCount.ToString(CultureInfo.InvariantCulture),
                r.TotalAmount.ToString("F2", CultureInfo.InvariantCulture)
            }));
}
