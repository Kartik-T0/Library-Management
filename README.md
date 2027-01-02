# Library Management System

A full-stack, multi-tenant library management application for managing catalog inventory, library members, borrows, holds, fines, reports, audit logs, and announcements.

The repository contains an Angular 21 client and an ASP.NET Core 10 API backed by PostgreSQL. The application supports subdomain and `X-Tenant` workspace resolution, per-tenant data isolation, JWT authentication with rotating refresh tokens, role-based permissions, hash-chained audit logging, and authenticated local book-cover storage.

## Table of Contents

- [Features](#features)
- [Architecture](#architecture)
- [Technology Stack](#technology-stack)
- [Repository Structure](#repository-structure)
- [Prerequisites](#prerequisites)
- [Quick Start](#quick-start)
- [Database Setup](#database-setup)
- [Configuration](#configuration)
- [Demo Accounts](#demo-accounts)
- [Running the Application](#running-the-application)
- [Available Routes](#available-routes)
- [API Overview](#api-overview)
- [Testing](#testing)
- [Build for Production](#build-for-production)
- [Security and Tenant Isolation](#security-and-tenant-isolation)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)

## Features

### Catalog and inventory

- Create and edit books with title, author, ISBN, publisher, category, publication year, and description.
- Fetch book metadata and covers by ISBN (10 or 13 digits) during book creation.
- Generate physical copies in batches with automatic tenant-prefixed barcodes and searchable shelf presets (`Shelf A` through `Shelf D`).
- Select individual copies or use **Select all** to delete available copies in bulk; copies with historical borrow records are marked `Withdrawn` to preserve loan history while active borrowed or held copies are protected from deletion.
- Upload and serve JPG/PNG book covers (up to 2 MB) over authenticated API requests.
- Soft-delete books (`IsDeleted`, `DeletedOnUtc`) so historical borrows, holds, and fines remain intact.

### Circulation (Borrows and returns)

- Issue, renew, and return borrows according to tenant circulation policy rules.
- Filter, search, sort, and paginate active, overdue, and returned borrows.
- Configure default borrow duration, renewal limits, grace periods, weekend handling, and per-member item limits.

### Members

- Create, edit, search, filter, and paginate member profiles.
- Link member profiles to login accounts automatically or on creation.
- Soft-delete inactive accounts and permanently delete eligible profiles (including member self-service profile updates and deletion).
- Inspect per-member borrow and fine history.

### Holds and reservations

- Filter hold selection strictly to books whose copies are all currently borrowed (`availableCopies === 0`).
- Place and cancel holds for members or via member self-service, with queue position tracking.
- Automatically assign returned copies to the next waiting hold and expire uncollected pickup holds via `HoldExpiryBackgroundService`.

### Fines

- Calculate overdue fines automatically and record manual lost-item or damaged-item fines.
- Record partial or full fine payments and waive fines with reasons.
- Configure daily overdue rates, per-item fine caps, currency, and borrowing block thresholds.

### Reports and audit log

- View operational reports covering monthly borrows, most-borrowed books, overdue items by member, monthly fines collected, and new member registrations.
- Track entity changes in an append-only, SHA-256 hash-chained audit log (`AuditSaveChangesInterceptor`) with field-level `before`/`after` JSON diffs and filterable inspection.

### Member portal and workspace UI

- View member borrowing summaries, borrow history, notices, and announcements; submit renewal requests; create and delete staff announcements.
- Switch between light and dark workspace themes and toggle English/Hindi (`en`/`hi`) labels.
- Use press-and-hold confirmation buttons for destructive actions (cancelling holds, returning borrows, deleting copies, books, or members) and persistent page-size preferences across tables.

### Administration and security

- ASP.NET Core Identity users and roles scoped per tenant.
- JWT access tokens, rotating refresh tokens, password change, and development password-reset token logging.
- Fine-grained permission claims across catalog, members, borrows, holds, fines, reports, audit logs, announcements, and tenant settings.
- Tenant resolution by subdomain or `X-Tenant` header (Development fallback), enforced by EF Core global query filters and `SaveChanges` tenant write checks.

## Architecture

```text
Browser
  |
  | Angular routes and HTTP requests
  v
Angular 21 SPA
  |
  | /api/* and /health, with X-Tenant and Bearer headers
  v
ASP.NET Core 10 API
  |
  | Controllers -> Services -> Repositories / EF Core
  v
PostgreSQL
```

The backend follows a layered .NET structure:

```text
LibraryManagement.Server
        |
        v
LibraryManagement.Service
        |
        v
LibraryManagement.Repository
        |
        v
LibraryManagement.Core
```

- **Server:** HTTP controllers, tenant resolution middleware, dependency injection, authentication, and background jobs.
- **Service:** Business rules, validation, ISBN lookup, reporting, audit queries, and policy enforcement.
- **Repository:** EF Core `LibraryDbContext`, entity configurations, audit interceptor, migrations, seeders, and local file storage.
- **Core:** Domain entities, enums, interfaces, tenant contracts, roles, and permissions.

## Technology Stack

| Area | Technology |
| --- | --- |
| Frontend | Angular 21, TypeScript 5.9, RxJS 7.8 |
| Backend | ASP.NET Core 10, C# Controllers API |
| Database | PostgreSQL, Entity Framework Core 10 |
| Authentication | ASP.NET Core Identity, JWT Bearer, rotating refresh tokens |
| Logging & Audit | Serilog, EF Core `SaveChanges` hash-chained audit interceptor |
| API documentation | OpenAPI in Development |
| Testing | xUnit, EF Core InMemory, Coverlet, Vitest |
| Deployment | GitHub Actions (Azure App Service API), Vercel (Angular SPA) |

## Repository Structure

```text
.
|-- .github/workflows/                 # CI/CD workflows (Azure App Service deploy)
|-- docs/                              # Domain rule specifications (audit, circulation, fines, holds, portal, reports)
|-- LibraryManagement.Server/          # ASP.NET Core API host
|   |-- Controllers/                   # HTTP endpoints
|   |-- BackgroundJobs/                # Hold expiration background service
|   |-- Middleware/                    # Tenant resolution middleware
|   |-- appsettings.json
|   |-- appsettings.Development.json
|   `-- Program.cs
|-- LibraryManagement.Core/            # Entities, enums, interfaces, security constants
|-- LibraryManagement.Repository/      # EF Core DbContext, auditing, migrations, seeders, storage
|-- LibraryManagement.Service/         # Application, reporting, audit, and policy services
|-- LibraryManagement.Tests/           # .NET tenant isolation and audit log tests
|-- librarymanagement.client/          # Angular 21 application
|   `-- src/app/
|       |-- core/                      # Permission guards, auth/tenant interceptors, services
|       |-- features/                  # Overview, catalog, members, circulation, holds, fines, reports, audit, settings, auth
|       |-- layout/                    # Tenant shell, sidebar, top bar
|       `-- shared/                    # Pill select, hold-to-confirm button, pagination, skeleton, directives
|-- LibraryManagement.slnx             # Solution entry point
`-- README.md
```

## Prerequisites

Install the following:

- [.NET 10 SDK](https://dotnet.microsoft.com/download)
- [PostgreSQL 14 or newer](https://www.postgresql.org/download/)
- [Node.js](https://nodejs.org/) 20.19+ or 22.12+ (for Angular 21) and npm
- Git

Optional:

- Visual Studio 2022 (or newer), or VS Code with C# and Angular extensions
- `dotnet-ef` for managing EF Core migrations

Install the EF Core CLI if it is not already installed:

```powershell
dotnet tool install --global dotnet-ef
```

## Quick Start

### 1. Create the PostgreSQL database

Create a database named `librarymanagement` and verify PostgreSQL is listening on port `5432`:

```sql
CREATE DATABASE librarymanagement;
```

Default development connection defaults:

- Host: `localhost`
- Port: `5432`
- Database: `librarymanagement`
- Username: `postgres`

### 2. Configure the database password

Store the password as a .NET user secret so it stays out of source control:

```powershell
dotnet user-secrets set "Database:Password" "<POSTGRES_PASSWORD>" --project LibraryManagement.Server
```

Or provide the full connection string via an environment variable:

```powershell
$env:ConnectionStrings__DefaultConnection = "Host=localhost;Port=5432;Database=librarymanagement;Username=postgres;Password=<POSTGRES_PASSWORD>"
```

### 3. Configure the JWT signing key

Set a signing key of 32 or more characters before starting the API:

```powershell
dotnet user-secrets set "Jwt:SigningKey" "<A-SECURE-RANDOM-SIGNING-KEY-OF-32-OR-MORE-CHARACTERS>" --project LibraryManagement.Server
```

Or use an environment variable:

```powershell
$env:Jwt__SigningKey = "<A-SECURE-RANDOM-SIGNING-KEY-OF-32-OR-MORE-CHARACTERS>"
```

### 4. Apply migrations

Pending EF Core migrations run automatically when the API starts (`Database.MigrateAsync()`). You can also apply them manually from the repository root:

```powershell
dotnet ef database update --project LibraryManagement.Repository --startup-project LibraryManagement.Server
```

In Development, startup seeding creates:

- Sample library tenants (`central` and `riverside`)
- Identity roles and permission claims
- Demo staff and member accounts
- Sample books, physical copies, borrows, and holds

### 5. Restore and run

Restore and build the .NET solution:

```powershell
dotnet restore LibraryManagement.slnx
dotnet build LibraryManagement.slnx
```

Install Angular dependencies:

```powershell
cd librarymanagement.client
npm install
cd ..
```

Start the API (ensure `LibraryManagement.Server/wwwroot` exists if running outside Visual Studio prior to a client publish):

```powershell
New-Item -ItemType Directory -Force -Path LibraryManagement.Server/wwwroot | Out-Null
dotnet run --project LibraryManagement.Server --launch-profile https
```

In a second terminal, start the Angular dev server:

```powershell
cd librarymanagement.client
npm start
```

Local URLs:

- Angular client: `https://localhost:52403`
- API (HTTPS): `https://localhost:7090`
- API (HTTP): `http://localhost:5145`
- Health check: `https://localhost:7090/health`
- OpenAPI spec (Development): `https://localhost:7090/openapi/v1.json`

## Database Setup

EF Core migrations live in `LibraryManagement.Repository/Migrations`.

Add a new migration after changing entities or EF configurations:

```powershell
dotnet ef migrations add <MigrationName> --project LibraryManagement.Repository --startup-project LibraryManagement.Server
```

Apply pending migrations:

```powershell
dotnet ef database update --project LibraryManagement.Repository --startup-project LibraryManagement.Server
```

Remove the latest unapplied migration:

```powershell
dotnet ef migrations remove --project LibraryManagement.Repository --startup-project LibraryManagement.Server
```

## Configuration

### Application settings

`appsettings.json` defines default identity and circulation policy values:

| Setting | Purpose | Default |
| --- | --- | --- |
| `Jwt:Issuer` | JWT issuer | `LibraryManagement` |
| `Jwt:Audience` | JWT audience | `LibraryManagementClient` |
| `Jwt:SigningKey` | Symmetric JWT signing key | User secret or environment variable required |
| `Jwt:AccessTokenMinutes` | Access-token lifetime | `15` |
| `Jwt:RefreshTokenDays` | Refresh-token lifetime | `7` |
| `LoanPolicy:LoanPeriodDays` | Default borrow duration (days) | `14` |
| `LoanPolicy:MaxItemsPerMember` | Maximum open borrows per member | `5` |
| `LoanPolicy:MaxRenewals` | Maximum renewals per borrow | `2` |
| `HoldPolicy:MaxActiveHoldsPerMember` | Maximum active holds per member | `3` |
| `HoldPolicy:PickupWindowDays` | Hold pickup window (days) | `3` |
| `FinePolicy:DailyOverdueRate` | Daily overdue rate | `5.00` |
| `FinePolicy:MaxFinePerItem` | Maximum fine per item | `200.00` |
| `FinePolicy:Currency` | Fine currency code | `INR` |

Override any setting with double-underscore environment variables:

```text
Jwt__SigningKey
Jwt__AccessTokenMinutes
Database__Password
ConnectionStrings__DefaultConnection
FinePolicy__Currency
```

### Development settings

`appsettings.Development.json` configures local PostgreSQL defaults and a development `SuperAdminKey`. Keep production `SuperAdminKey` and `Jwt:SigningKey` values in a secret manager or environment variables, and never reuse development keys in production.

### Tenant resolution

The API resolves the active tenant in order:

1. Hostname subdomain (for example `central.localhost` or `riverside.example.com`)
2. `X-Tenant` request header (enabled in Development; disabled in Production where subdomain routing is required)

In the Angular client, users select their workspace on `/login` (`TenantService`), and `tenantInterceptor` attaches `X-Tenant` to API requests.

## Demo Accounts

> **Important:** Seeding runs only in `Development` after migrations finish and must not be enabled against a production database.

Development seeds two workspaces accessible from `https://localhost:52403/login`:

| Workspace | Subdomain / `X-Tenant` |
| --- | --- |
| Central City Library | `central` |
| Riverside Library | `riverside` |

Each workspace is seeded with password `Password123`:

| Role | Email pattern |
| --- | --- |
| Tenant Admin | `admin@<tenant>.org` |
| Librarian | `librarian@<tenant>.org` |
| Member | `member@<tenant>.org` |

Examples: `admin@central.org`, `librarian@riverside.org`, `member@central.org`. Additional seeded member logins include `phoenix@<tenant>.org` and `lana@<tenant>.org` (password `Password123`).

## Running the Application

### Visual Studio

Open `LibraryManagement.slnx` and choose one of the configured launch profiles:

- `Full stack with Chrome` - starts the ASP.NET Core API and Angular dev server, then opens Chrome.
- `Full stack with Edge` - starts the ASP.NET Core API and Angular dev server, then opens Edge.
- `Server only` - starts only the ASP.NET Core API.
- `Angular client only` - starts only the Angular dev server (proxying `/api/*` via `proxy.conf.js`).

### API only

```powershell
New-Item -ItemType Directory -Force -Path LibraryManagement.Server/wwwroot | Out-Null
dotnet run --project LibraryManagement.Server --launch-profile https
```

### Angular only

```powershell
cd librarymanagement.client
npm start
```

### Angular production build

```powershell
cd librarymanagement.client
npm run build
```

Production assets are emitted to `librarymanagement.client/dist/librarymanagement.client/browser`.

## Available Routes

| Route | Required Permission | Purpose |
| --- | --- | --- |
| `/login` | Public | Workspace selection, sign-in, and member registration |
| `/overview` | Authenticated | Operational dashboard, member portal summary, and announcements |
| `/catalog` | `books.view` | Book catalog, ISBN lookup, cover uploads, and physical copy management |
| `/members` | `members.view` | Member directory, profile editing, history, and account deletion |
| `/circulation` | `loans.issue` | Borrow issuance, renewals, and returns |
| `/holds` | `holds.place` | Hold queue management and hold placement on borrowed titles |
| `/fines` | `fines.view` | Overdue, lost, and damaged fine tracking, payments, and waivers |
| `/reports` | `reports.view` | Circulation, overdue, fine collection, and member growth analytics |
| `/audit` | `audit.view` | Filterable, hash-chained audit trail inspector |
| `/settings` | `tenant.manage` | Borrowing, hold, and fine policy configuration |

Routes are protected by `permissionGuard`; navigation items and actions hidden or restricted by permission are also enforced by `[Authorize(Policy = ...)]` on the API.

## API Overview

Authentication routes under `/api/auth`:

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Register a member account |
| `POST` | `/api/auth/login` | Sign in and receive access + refresh tokens |
| `POST` | `/api/auth/refresh` | Rotate a refresh token |
| `POST` | `/api/auth/logout` | Revoke a refresh token |
| `POST` | `/api/auth/forgot-password` | Generate a password reset token |
| `POST` | `/api/auth/reset-password` | Reset password with token |
| `POST` | `/api/auth/change-password` | Change password for the signed-in user |
| `GET` | `/api/auth/me` | Return current user profile, roles, and permissions |

Operational routes:

| Area | Endpoints |
| --- | --- |
| Tenant & Dashboard | `GET /api/tenant/list`, `GET /api/tenant/current`, `GET /api/dashboard/counts` |
| Books & Copies | `GET/POST /api/books`, `GET/PUT/DELETE /api/books/{id}`, `GET /api/books/isbn/{isbn}`, `GET/PUT /api/books/{id}/cover`, `GET /api/books/{id}/copies`, `POST /api/books/{id}/copies/batch`, `POST /api/books/{id}/copies/delete`, `DELETE /api/books/{id}/copies/{copyId}` |
| Members | `GET/POST /api/members`, `GET/PUT/DELETE /api/members/{id}`, `PATCH /api/members/{id}/status`, `GET/PUT/DELETE /api/me/member-profile` |
| Circulation | `GET/POST /api/loans`, `POST /api/loans/{id}/return`, `POST /api/loans/{id}/renew`, `GET /api/loans/overdue`, `GET /api/members/{id}/loans`, `GET/PUT /api/circulation/policy` |
| Holds | `GET/POST /api/holds`, `DELETE /api/holds/{id}` |
| Fines | `GET /api/fines`, `GET /api/members/{id}/fines`, `POST /api/fines/lost`, `POST /api/fines/damaged`, `POST /api/fines/{id}/payments`, `POST /api/fines/{id}/waive` |
| Member Portal & Announcements | `GET /api/me/summary`, `GET /api/me/borrows`, `POST /api/me/borrows/{id}/renew-request`, `GET /api/me/notices`, `GET/POST /api/announcements`, `DELETE /api/announcements/{id}` |
| Reports | `GET /api/reports/borrows-per-month`, `GET /api/reports/most-borrowed`, `GET /api/reports/overdue-by-member`, `GET /api/reports/fines-collected-per-month`, `GET /api/reports/new-members-per-month` |
| Audit | `GET /api/audit`, `GET /api/audit/options` |
| Super Admin | `GET/POST /api/admin/tenants`, `PATCH /api/admin/tenants/{id}/active` |

Health is exposed at `/health`, and OpenAPI is served at `/openapi/v1.json` in Development.

Authenticated tenant requests include:

```text
X-Tenant: central
Authorization: Bearer <access-token>
```

Super-admin tenant management endpoints authenticate with `X-Super-Admin-Key`.

## Testing

Run all .NET tests:

```powershell
dotnet test LibraryManagement.slnx
```

Run the test project directly:

```powershell
dotnet test LibraryManagement.Tests/LibraryManagement.Tests.csproj
```

Run Angular unit tests:

```powershell
cd librarymanagement.client
npm test
```

The xUnit suite in `LibraryManagement.Tests` covers:

- **Tenant isolation (`TenantIsolationTests`):** Verifies global query filters prevent cross-tenant reads and `SaveChanges` blocks cross-tenant writes.
- **Audit integrity (`AuditLogTests`):** Verifies field-level JSON diff generation, SHA-256 hash-chain continuity across updates, and rejection of any modification or deletion of `AuditEntry` rows.

## Build for Production

Publish the ASP.NET Core API:

```powershell
dotnet publish LibraryManagement.Server/LibraryManagement.Server.csproj -c Release -o publish
```

Build the Angular SPA:

```powershell
cd librarymanagement.client
npm run build
```

Production deployment checklist:

- Enforce HTTPS with valid TLS certificates.
- Set `ASPNETCORE_ENVIRONMENT=Production`.
- Configure strong `Jwt:SigningKey` and `SuperAdminKey` secrets via environment variables or a managed secret store.
- Provide a dedicated PostgreSQL connection string and credentials.
- Host the Angular production bundle (`dist/librarymanagement.client/browser`) either in the API's `wwwroot` or on a static host (such as Vercel) configured to proxy `/api/*` to the backend.
- Persist and back up `LibraryManagement.Server/storage` (local book-cover uploads) outside ephemeral container filesystems.
- Configure tenant subdomain DNS (`X-Tenant` header fallback is disabled in Production) and restrict CORS origins.

## Security and Tenant Isolation

- Tenant-scoped entities implement `ITenantOwned` and are filtered automatically by EF Core global query filters.
- `TenantResolutionMiddleware` validates that the resolved tenant exists and is active before populating `TenantContext`.
- `LibraryDbContext` stamps `CurrentTenantId` on new entities and throws on cross-tenant updates or deletes.
- `AuditEntry` records are append-only (`EnforceAuditImmutability()`) and linked per tenant via SHA-256 hashes.
- Book cover downloads require `books.view` authorization (`[Authorize(Policy = Permissions.BooksView)]`) and validate tenant-prefixed storage paths to prevent path traversal.
- ASP.NET Core Identity usernames and emails are unique per tenant, and JWTs embed tenant, role, and permission claims.

## Troubleshooting

### `DirectoryNotFoundException` for `LibraryManagement.Server\wwwroot` on startup

When running `dotnet run --project LibraryManagement.Server` directly without publishing the Angular build into `wwwroot`, create the folder once after building:

```powershell
New-Item -ItemType Directory -Force -Path LibraryManagement.Server/wwwroot | Out-Null
```

### The API cannot connect to PostgreSQL

- Verify PostgreSQL is running and the `librarymanagement` database exists.
- Check `Database:Password` in user secrets or `ConnectionStrings__DefaultConnection` in environment variables.

### JWT authentication fails at startup

Configure `Jwt:SigningKey` (32+ characters) via `dotnet user-secrets` or `Jwt__SigningKey`.

### Requests return `Tenant not found`

- Confirm the workspace (`central` or `riverside`) exists and is active.
- Check that `X-Tenant` is sent in Development or that a valid tenant subdomain is used.

### PowerShell blocks `npm.ps1`

Allow local scripts for your Windows user account:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

Or bypass for the current PowerShell session only:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
```

### Password reset token is not emailed

Email delivery is not configured; in Development, password reset tokens are written to the API console log for testing against `POST /api/auth/reset-password`.

## Contributing

1. Create a feature branch.
2. Keep pull requests focused on a single feature or fix.
3. Add EF Core migrations when modifying persisted entity schemas.
4. Add or update xUnit / Vitest tests and verify `ng build` and `dotnet test` pass.
5. Open a pull request summarizing setup or verification steps.

## License

This project is licensed under the **MIT License**.
