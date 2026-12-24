namespace LibraryManagement.Service.Options;

public class HoldPolicyOptions
{
    public const string SectionName = "HoldPolicy";

    public int MaxActiveHoldsPerMember { get; set; } = 3;
    public int PickupWindowDays { get; set; } = 3;
}
