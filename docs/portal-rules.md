# Module 9 — Member Portal Rules

Confirmed rules for the Member Portal, derived directly from user answers.

## A. Dashboard Summary
- **Scope**: Members only see details about their own profile/summary (current borrows, holds, unpaid fines, membership expiry). Never another member's data.
  - *Source*: User answer ("members should only see the details abt their profile").

## B. Borrow History
- **History window**: Last **90 days**.
- **Included statuses**: Both **returned** items and **still-borrowed** items are visible.
- **Privacy setting**: Members **cannot** hide their borrow history.
- **Staff visibility**: Both **Librarian** and **Tenant Admin** can see all borrow history across members.
  - *Source*: User answer ("90 days , both shoudl be visible and member cant hide their history and both librarian and admin can see all history of everyone").

## C. Catalog & Holds (Member Side)
- **Catalog search**: Members can search the **full catalog**, with an optional filter for **available only** vs **all books**.
- **Availability display**: General status only (**`Available`**, **`Waiting`**, or **`Unavailable`**) — not exact copy counts.
- **Placing holds**: Members place holds from the **holds** endpoint/section.
  - *Source*: User answer ("member can see all give an option to filter only avl or all books , member should only see avl / waiting / unavl , member can only pplace hold from the hold section").

## D. Account Self-Service
- **Profile updates**: Members can update their own profile, with **OTP verification** required for changing **phone number** and **email** (OTP logged to console in Development; real SMS/email delivery is a TODO).
- **Renewals**: Members **apply/request** a renewal from the portal; a **Librarian** must approve/accept it (Module 6 renewal limits/rules apply upon approval).
  - *Source*: User answer ("member can update their profile but i want to use otp for security prurposes for both phone number and email, member should apply for renewal which would be accepted by the librarian in order to accept it").

## E. Notifications & Announcements
- **Notices**: Stored in the database and **automatically synchronized/cleaned up** from current data (e.g., "hold is ready" is removed once the hold is fulfilled, cancelled, or expired).
- **Announcements**: Members see library announcements **written by Librarians** (and Tenant Admins).
  - *New permission proposed*: `announcements.manage` (granted to `Librarian` and `TenantAdmin`).
  - *Source*: User answer ("yes, it should be stored but should be updated regularily using curretn data like if it shows hold is ready it shouldnt always show that and at some point it goes away , member should see the annoucement writen for them written by librarian").
