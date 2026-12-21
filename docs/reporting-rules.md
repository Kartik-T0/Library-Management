# Module 10: Staff Dashboard & Reports — Reporting Rules

All rules below are derived strictly from the user's confirmed answers. No unconfirmed assumptions are included.

---

## A. Dashboard Counts

| # | Rule | Confirmed Value | Source |
|---|------|-----------------|--------|
| 1 | Dashboard counts list | Keep the current layout: **total books**, **total copies**, **copies on loan**, **overdue borrows**, **members**, **unpaid fines (count and total amount)** | User answer (Q1) |
| 2 | "Books" count definition | **Titles only** (`Books` count) — includes all books in the library even if copies are overdue | User answer (Q2, Q5) |
| 3 | Member statuses included in member count | **Everyone except deleted accounts** (includes Active, Suspended, Expired, and Deactivated members) | User answer (Q3) |
| 4 | Copy statuses in total copies | **Exclude Lost copies** (if a copy is `Lost`, do not count it). *Note: Withdrawn copy handling is not separately specified; only `Lost` exclusion is confirmed (`TODO` if `Withdrawn` should also be excluded).* | User answer (Q4) |

---

## B. Time Windows

| # | Rule | Confirmed Value | Source |
|---|------|-----------------|--------|
| 5 | Overdue reference point & book count | Total book count includes all library books even if overdue; overdue borrows count is evaluated **as of now** (no chosen-day parameter) | User answer (Q5) |
| 6 | Period comparison | **None** (no previous-period comparison on dashboard) | User answer (Q6) |
| 7 | Time zone for day and month boundaries | **IST (`Asia/Kolkata`, UTC+05:30)** | User answer (Q7) |

---

## C. Reports

| # | Rule | Confirmed Value | Source |
|---|------|-----------------|--------|
| 8 | Enabled reports | All 5 reports: **Borrows per month**, **Most-borrowed titles**, **Overdue by member**, **Fines collected per month**, **New members per month** | User answer (Q8) |
| 9 | Borrows per month definition | Count of borrows **issued** in that month | User answer (Q9) |
| 10 | Most-borrowed titles limit & period | **Top 10** titles; user can choose time period between **1 month**, **6 months**, **1 year**, and **all time** (plus optional `from`/`to` range) | User answer (Q10) |
| 11 | Filtering by category / branch | **Skip branch filtering**; provide **optional `category` filter** on book/borrow reports | User answer (Q11) |
| 12 | Default date ranges | **Monthly reports** (*borrows per month*, *fines collected per month*, *new members per month*): **current month only** (in IST), expandable via `from`/`to`. **Most-borrowed titles**: **1 month** (default period, selectable between `1m`, `6m`, `1y`, `all`). **Overdue by member**: **as of now**. | User answer (Q12) |

---

## D. Output, Access & Caching

| # | Rule | Confirmed Value | Source |
|---|------|-----------------|--------|
| 13 | Output formats | **JSON and CSV export** for **all 5 reports** | User answer (Q13) |
| 14 | Access & permissions | New **`reports.view`** permission assigned to **`Librarian`** and **`TenantAdmin`** only (not `Member`) | User answer (Q14 + approval) |
| 15 | Caching | **No caching** (every request queries live database data) | User answer (Q15) |
