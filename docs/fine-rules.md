# Fine rules

> Confirmed rules for Module 8 (Fines).

| # | Rule | Value | Source |
|---|------|-------|--------|
| A1 | Overdue rate | ₹5 per day | User answer |
| A2 | Maximum fine per item | ₹200 | User answer |
| A3 | Cap behavior | Stops at the ₹200 cap | User answer |
| A4 | When fine is calculated | On return (not accrued daily while out) | User answer |
| A5 | Currency & precision | Single currency `INR`, 2 decimal places (`decimal(10,2)`) | User answer |
| B6 | Lost-item fine | Replacement cost / set per title (staff supplies amount or book replacement cost) | User answer |
| B7 | Damaged-item fine | Staff enters amount and damage note | User answer |
| B8 | Other fines | None | User answer |
| C9 | Payment method | Cash at desk only; online payment **TODO** | User answer |
| C10 | Partial payments | Allowed (`PartiallyPaid` -> `Paid`) | User answer |
| C11 | Who can waive | Any staff with `fines.manage`; waiver reason is required | User answer |
| C12 | Staff waiver limit | No limit | User answer |
| D13 | Borrowing block threshold | Any unpaid fine amount > ₹0 | User answer |
| D14 | Hold block | Blocked until all fines are paid (unpaid > ₹0) | User answer |
| D15 | Unblocking | Lifted immediately once paid or waived | User answer |
| E16 | Late return while suspended | Fine is still charged | User answer |
| E17 | Reversal / refund after payment | **TODO** (deferred) | User answer |

## Permissions
- `fines.view` (new) — `Member` (own fines only), `Librarian`, `TenantAdmin`
- `fines.manage` (existing) — `Librarian`, `TenantAdmin` (payments, lost/damaged fines, waivers)
