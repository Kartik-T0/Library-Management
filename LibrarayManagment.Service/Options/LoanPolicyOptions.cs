namespace LibrarayManagment.Service.Options;

public class LoanPolicyOptions
{
    public const string SectionName = "LoanPolicy";

    public int LoanPeriodDays { get; set; } = 14;
    public bool SkipWeekends { get; set; }
    public int MaxItemsPerMember { get; set; } = 5;
    public int MaxRenewals { get; set; } = 2;
    public bool AllowRenewalWhenOverdue { get; set; }
    public bool BlockRenewalWhenHeld { get; set; } = true;
    public int GracePeriodDays { get; set; }
    public decimal? FineBlockThreshold { get; set; }
}
