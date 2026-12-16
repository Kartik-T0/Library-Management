# Circulation rules

> **Status: ASSUMED DEFAULTS.** The policy questions were not answered, so on your instruction ("for now assume the values accordingly") these values were assumed. They are stored **per tenant** in the `circulation_policies` table and a Tenant Admin can change them in the app under **Settings -> Circulation policy** (`GET/PUT /api/circulation/policy`). Nothing below is hard-coded in the service logic.

| # | Rule | Default (assumed) | Setting | Source |
|---|------|-------------------|---------|--------|
| A1 | Standard loan period | 14 days, same for every member and item type | `LoanPeriodDays` | Assumed |
| A2 | Due date counted from | Issue date (not next closing day) | n/a | Assumed |
| A3 | Skip weekends in due date | No (calendar days) | `SkipWeekends` | Assumed |
| B4 | Max items on loan per member | 5 | `MaxItemsPerMember` | Assumed |
| B5 | Limits differ by member type | No, one limit for all | n/a | Assumed |
| C6 | Renewals allowed | Yes, up to 2 per loan (`0` disables renewal) | `MaxRenewals` | Assumed |
| C7 | Renew after overdue | No | `AllowRenewalWhenOverdue` | Assumed |
| C8 | Block renewal when another member has a hold | Yes (setting stored; **not enforced until Module 7**, holds do not exist yet) | `BlockRenewalWhenHeld` | Assumed |
| C9 | Permission for renewal | `loans.issue` (no separate `loans.renew`) | n/a | Assumed |
| C | New due date after renewal | Renewal date + loan period | n/a | Assumed |
| D10 | Fine on late return | **TODO Module 8** (no fine calculated now) | n/a | Assumed |
| D11 | Returned copy reissuable immediately | Yes, copy goes straight back to `Available` | n/a | Assumed |
| E12 | Block borrowing on unpaid fines | Setting stored, empty = no block (**TODO Module 8**, not enforced) | `FineBlockThreshold` | Assumed |
| F13 | Grace period before overdue | 0 days | `GracePeriodDays` | Assumed |
| F14 | Member suspended while item is out | Loan stays open and the item can still be returned; suspension only blocks **new** loans and renewals is allowed to continue to follow the member's eligibility check (see Renewal below) | n/a | Assumed |

## Enforcement summary
- **Issue:** member must exist and be eligible (`Active`, membership not expired); copy must exist and be `Available`; member's open loans must be below `MaxItemsPerMember`.
- **Renew:** loan must be `Open`; `MaxRenewals > 0`; `RenewalCount < MaxRenewals`; if past due date + grace, only when `AllowRenewalWhenOverdue`; the member must still be eligible to borrow.
- **Return:** loan must be `Open`; copy returns to `Available`; no fine yet.
- **Concurrency:** one open loan per copy (filtered unique index) plus `RowVersion` check on the copy; the loser gets `409`.
