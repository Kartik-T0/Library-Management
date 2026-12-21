# Module 11: Audit Log — Confirmed Policy Rules

All rules below are derived strictly from the user's confirmed answers. No unconfirmed assumptions are included.

---

## A. What Gets Audited

| # | Rule | Confirmed Value | Source |
|---|------|-----------------|--------|
| 1 | Audited entities | All tenant-owned (`ITenantOwned`) entities (excluding `RefreshToken` and `ProfileOtp` per Rule 5) | User answer (Q1) |
| 2 | Reads vs. changes | **Only changes** (`Created`, `Updated`, `Deleted`); reads/views are not audited | User answer (Q2) |
| 3 | Authentication events | **Kept separate** from this audit log (login success/failure, password resets are not recorded here) | User answer (Q3) |

---

## B. What Is Recorded

| # | Rule | Confirmed Value | Source |
|---|------|-----------------|--------|
| 4 | Update diff detail | **Only changed fields** (store `{ before, after }` only for modified properties) | User answer (Q4) |
| 5 | Sensitive fields | **Exclude** sensitive fields (`PasswordHash`, `SecurityStamp`, `ConcurrencyStamp`, `RefreshToken` / `TokenHash`, `ProfileOtp` / `OtpHash` / `Code`) — never audit or log passwords, password hashes, refresh tokens, or OTPs | User answer (Q5) |
| 6 | IP address & user agent | **Do not record** IP address or user agent | User answer (Q6) |

---

## C. Retention and Integrity

| # | Rule | Confirmed Value | Source |
|---|------|-----------------|--------|
| 7 | Retention period | **1 year** (365 days) | User answer (Q7) |
| 8 | Tamper-evidence | **Tamper-evident hash chain** (append-only table with per-tenant `PreviousHash` + SHA-256 `EntryHash`, plus DbContext-level block on updates/deletes) | User answer (Q8) |
| 9 | Tenant deletion | **Keep** audit records when a tenant is deleted (no cascade delete from `Tenants`) | User answer (Q9) |

---

## D. Viewing and Filtering

| # | Rule | Confirmed Value | Source |
|---|------|-----------------|--------|
| 10 | Who can view | **Tenant Admin only** via existing `Permissions.AuditView` (`audit.view`) policy | User answer (Q10) |
| 11 | Supported filters | `userId`, `entityType`, `action`, date range (`from`, `to`), and `entityId` | User answer (Q11) |
| 12 | CSV export | **Yes**, support `?format=csv` (or `Accept: text/csv`), and **exports themselves are audited** (`Exported` action) | User answer (Q12) |

---

## E. Edge Cases

| # | Rule | Confirmed Value | Source |
|---|------|-----------------|--------|
| 13 | Rolled-back transactions | **Only committed changes** are logged (audit entries are written in the same DB transaction so a rollback leaves no audit row) | User answer (Q13) |
| 14 | System / background jobs | **Do not record** background job actions (e.g., `HoldExpiryBackgroundService`) | User answer (Q14) |
