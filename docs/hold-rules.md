# Hold rules

> Confirmed rules for Module 7 (Holds).

| # | Rule | Value | Source |
|---|------|-------|--------|
| A1 | Who can place a hold | Both (members for themselves, staff on behalf of members) | User answer |
| A2 | Hold a title already borrowed by same member | Blocked | User answer |
| A3 | Max active holds per member | 3 | User answer |
| A4 | Hold when copies are available | Blocked (only when 0 copies are `Available`) | User answer |
| B5 | Assignment on return | Automatic to first hold in queue | User answer |
| B6 | Queue ordering | Strictly first-come-first-served by `PlacedOnUtc` | User answer |
| B7 | Lock assigned copy from walk-in borrow | Yes (marked `OnHold`, cannot be borrowed at desk by others) | User answer |
| C8 | Pickup window before expiry | 3 days | User answer |
| C9 | After hold expires | Pass copy to next person in queue (or `Available` if none) | User answer |
| C10 | Notification when hold is ready | **TODO** (deferred to Notifications module) | User answer |
| D11 | Member cancellation | Any time while `Waiting` or `ReadyForPickup` | User answer |
| D12 | Block suspended / fined members | Block suspended members now; unpaid fines **TODO** Module 8 | User answer |
| E13 | Block renewal when hold exists on title | Yes (resolves Module 6 TODO) | User answer |
| E14 | Reserved copy status | `OnHold` (not counted as `Available` for desk borrowing) | User answer |

## Permissions & Scheduler
- `holds.place` — `Member`, `Librarian`, `TenantAdmin`
- `holds.manage` — `Librarian`, `TenantAdmin`
- Background expiry job: `HoldExpiryBackgroundService` (`IHostedService`)
