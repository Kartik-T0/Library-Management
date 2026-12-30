using LibraryManagement.Core.Interfaces;

namespace LibraryManagement.Core.Entities;

public class CirculationPolicy : ITenantOwned
{
    public Guid Id { get; set; }
    public Guid TenantId { get; set; }
    public int LoanPeriodDays { get; set; } = 14;
    public bool SkipWeekends { get; set; } = false;
    public int MaxItemsPerMember { get; set; } = 5;
    public int MaxRenewals { get; set; } = 2;
    public bool AllowRenewalWhenOverdue { get; set; } = false;
    public bool BlockRenewalWhenHeld { get; set; } = true;
    public int GracePeriodDays { get; set; } = 0;
    public decimal DailyOverdueRate { get; set; } = 5.00m;
    public decimal? FineBlockThreshold { get; set; }
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}
