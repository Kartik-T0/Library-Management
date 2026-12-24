namespace LibraryManagement.Service.Options;

public class FinePolicyOptions
{
    public const string SectionName = "FinePolicy";

    public decimal DailyOverdueRate { get; set; } = 5.00m;
    public decimal MaxFinePerItem { get; set; } = 200.00m;
    public string Currency { get; set; } = "INR";
    public decimal BorrowBlockThreshold { get; set; } = 0.00m;
}
