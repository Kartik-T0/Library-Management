
# Library Management System

A full-stack, multi-tenant library management application for managing catalog inventory, library members, loans, holds, fines, announcements, and member accounts.

The repository contains an Angular 21 client and an ASP.NET Core 10 API backed by PostgreSQL. The application supports tenant-specific URLs and an `X-Tenant` header, per-tenant data isolation, JWT authentication, refresh tokens, role-based permissions, and local book-cover storage.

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

- Create and edit books with ISBN, author, publisher, category, publication year, and description.
- Manage individual physical copies with barcodes, locations, and copy status.
- Upload and serve book-cover images.
- Search and browse the tenant catalog.

### Circulation

- Issue and return loans.
- Renew loans according to configurable policy rules.
- View open, overdue, and member-specific loans.
- Configure loan periods, renewal limits, grace periods, weekend handling, and item limits.

### Members

- Create, update, search, and deactivate member profiles.
- Link member records to application users.
- Track membership status and expiration.
- Support tenant-specific member access.

### Holds

- Place and cancel holds.
- View active holds and holds for a book.
- Automatically expire uncollected holds through a background service.
- Configure maximum active holds and pickup windows.

### Fines

- Record lost-item and damaged-item fines.
- Record fine payments and waive fines.
- View member fines and tenant-wide fines.
- Configure daily overdue rates, maximum fines, currency, and borrowing thresholds.

### Member portal

- Show borrowing summaries, borrow history, notices, and announcements.
- Request renewals and review renewal requests.
- Update member profile information.
- Verify profile changes with OTP flow support.

### Administration and security

- ASP.NET Core Identity users and roles.
- JWT access tokens and rotating refresh tokens.
- Password reset (partial: token generation works; email delivery is not implemented and tokens are logged in Development) and account lockout support.
- Permission claims for tenant, catalog, member, loan, fine, hold, and announcement operations.
- Tenant resolution by subdomain or `X-Tenant` header.
- EF Core tenant query filters and write protection.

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
ASP.NET Core API
  |
  | Controllers -> Services -> Repositories / EF Core
  v
PostgreSQL
```

The application follows a layered .NET structure:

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

- **Server:** HTTP controllers, middleware, dependency injection, authentication, and background jobs.
- **Service:** Business rules and application operations.
- **Repository:** EF Core DbContext, entity configurations, migrations, seeders, and local file storage.
- **Core:** Domain entities, enums, interfaces, tenant contracts, roles, and permissions.

## Technology Stack

| Area | Technology |
| --- | --- |
| Frontend | Angular 21, TypeScript 5.9, RxJS 7.8 |
| Backend | ASP.NET Core 10, C#, Minimal/Controller API |
| Database | PostgreSQL, Entity Framework Core 10 |
| Authentication | ASP.NET Core Identity, JWT Bearer, refresh tokens |
| Logging | Serilog |
| API documentation | OpenAPI in Development |
| Testing | xUnit, EF Core InMemory, Coverlet |
| Frontend tooling | Angular CLI, npm, Vitest |

## Repository Structure

```text
.
|-- LibraryManagement.Server/          # ASP.NET Core API host
|   |-- Controllers/                  # HTTP endpoints
|   |-- BackgroundJobs/               # Hold expiration job
|   |-- Middleware/                   # Tenant resolution middleware
|   |-- appsettings.json
|   |-- appsettings.Development.json
|   `-- Program.cs
|-- LibraryManagement.Core/           # Entities, enums, interfaces, security
|-- LibraryManagement.Repository/     # EF Core, migrations, seeders, storage
|-- LibraryManagement.Service/        # Application and policy services
|-- LibraryManagement.Tests/          # .NET unit and isolation tests
|-- librarymanagement.client/          # Angular application
|   `-- src/app/
|       |-- core/                     # Guards, interceptors, services
|       |-- features/                 # Feature pages
|       |-- layout/                   # Shell, sidebar, top bar
|       `-- shared/                   # Shared UI components
|-- LibraryManagement.slnx            # Solution entry point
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
- `dotnet-ef` for applying migrations

Install the EF Core CLI if it is not already available:

```powershell
dotnet tool install --global dotnet-ef
```

## Quick Start

### 1. Create the PostgreSQL database

Create a database named `librarymanagement` and make sure PostgreSQL is running on port `5432`.

Example with `psql`:

```sql
CREATE DATABASE librarymanagement;
```

The default development connection string uses:

- Host: `localhost`
- Port: `5432`
- Database: `librarymanagement`
- Username: `postgres`

### 2. Configure the database password

Store the password as a .NET user secret so it is not committed to source control:

```powershell
dotnet user-secrets set "Database:Password" "<POSTGRES_PASSWORD>" --project LibraryManagement.Server
```

Alternatively, configure the complete connection string through an environment variable:

```powershell
$env:ConnectionStrings__DefaultConnection = "Host=localhost;Port=5432;Database=librarymanagement;Username=postgres;Password=<POSTGRES_PASSWORD>"
```

### 3. Configure the JWT signing key

The JWT signing key is required for authentication to start. Use a long, random value in Development and a managed secret in production.

```powershell
dotnet user-secrets set "Jwt:SigningKey" "<A-SECURE-RANDOM-SIGNING-KEY-OF-32-OR-MORE-CHARACTERS>" --project LibraryManagement.Server
```

If user secrets are not available, set an environment variable:

```powershell
$env:Jwt__SigningKey = "<A-SECURE-RANDOM-SIGNING-KEY-OF-32-OR-MORE-CHARACTERS>"
```

### 4. Apply migrations

Pending EF Core migrations are applied automatically when the API starts (`Database.MigrateAsync()`). You can also apply them manually from the repository root:

```powershell
dotnet ef database update --project LibraryManagement.Repository --startup-project LibraryManagement.Server
```

If the database is new, the Development startup process also seeds:

- Tenants
- Identity roles
- Demo users
- Demo members
- Sample books and copy records
- Example loans, holds, and catalog data

### 5. Restore and run

Restore and build the solution:

```powershell
dotnet restore LibraryManagement.slnx
dotnet build LibraryManagement.slnx
```

Restore Angular dependencies:

```powershell
cd librarymanagement.client
npm install
cd ..
```

Start the API:

```powershell
dotnet run --project LibraryManagement.Server
```

In a second terminal, start the Angular app:

```powershell
cd librarymanagement.client
npm start
```

Open:

- Angular: `https://localhost:52403`
- API over HTTP: `http://localhost:5145`
- API over HTTPS: `https://localhost:7090`
- Health: `https://localhost:7090/health`
- OpenAPI: `https://localhost:7090/openapi/v1.json`

## Database Setup

The database uses EF Core migrations stored in `LibraryManagement.Repository/Migrations`.

Create a migration after changing domain entities or EF configurations:

```powershell
dotnet ef migrations add <MigrationName> --project LibraryManagement.Repository --startup-project LibraryManagement.Server
```

Apply pending migrations:

```powershell
dotnet ef database update --project LibraryManagement.Repository --startup-project LibraryManagement.Server
```

Remove the most recent unapplied migration:

```powershell
dotnet ef migrations remove --project LibraryManagement.Repository --startup-project LibraryManagement.Server
```

The API automatically applies pending relational migrations during startup (`Database.MigrateAsync()`), before any Development seeding runs.

## Configuration

### Application settings

`appsettings.json` contains tenant-independent identity and policy defaults:

| Setting | Purpose | Default |
| --- | --- | --- |
| `Jwt:Issuer` | JWT issuer | `LibraryManagement` |
| `Jwt:Audience` | JWT audience | `LibraryManagementClient` |
| `Jwt:SigningKey` | Symmetric JWT signing key | User secret/environment variable required |
| `Jwt:AccessTokenMinutes` | Access-token lifetime | `15` |
| `Jwt:RefreshTokenDays` | Refresh-token lifetime | `7` |
| `LoanPolicy:LoanPeriodDays` | Standard loan duration | `14` |
| `LoanPolicy:MaxItemsPerMember` | Maximum open items | `5` |
| `LoanPolicy:MaxRenewals` | Maximum renewals | `2` |
| `HoldPolicy:MaxActiveHoldsPerMember` | Maximum active holds | `3` |
| `HoldPolicy:PickupWindowDays` | Hold pickup window | `3` |
| `FinePolicy:DailyOverdueRate` | Daily overdue fine | `5.00` |
| `FinePolicy:MaxFinePerItem` | Fine cap per item | `200.00` |
| `FinePolicy:Currency` | Fine currency | `INR` |

Environment variables can override JSON settings using the double-underscore convention, for example:

```text
Jwt__SigningKey
Jwt__AccessTokenMinutes
Database__Password
ConnectionStrings__DefaultConnection
FinePolicy__Currency
```

### Development settings

`appsettings.Development.json` defines the local PostgreSQL connection and a development `SuperAdminKey`. Move `SuperAdminKey` and `Jwt:SigningKey` to `dotnet user-secrets` or environment variables, and **never** use development keys in production.

### Tenant resolution

The API resolves tenants in this order:

1. Subdomain from a hostname such as `central.localhost` or `riverside.example.com`
2. `X-Tenant` request header (Development fallback only â€” **disabled in production**, where subdomain resolution is required)

The Angular tenant interceptor sends the current route tenant through `X-Tenant` during local development.

## Demo Accounts

> **Important:** Seeding only runs in `Development` (immediately after automatic EF Core migrations complete) and **must never** run against a production or shared database.

Development seeds two tenants:

| Tenant | Subdomain | URL |
| --- | --- | --- |
| Central City Library | `central` | `https://localhost:52403/central/login` |
| Riverside Library | `riverside` | `https://localhost:52403/riverside/login` |

For each tenant, the following accounts are created with password `Password123`:

| Role | Email pattern |
| --- | --- |
| Tenant Admin | `admin@<tenant>.org` |
| Librarian | `librarian@<tenant>.org` |
| Member | `member@<tenant>.org` |

Examples:

- `admin@central.org`
- `librarian@riverside.org`
- `member@central.org`

Additional seeded member accounts include `phoenix@<tenant>.org` and `lana@<tenant>.org`, both with password `Password123`.

## Running the Application

### Visual Studio

Open `LibraryManagement.slnx` and run the solution. The repository includes launch profiles for the API and Angular client.

Available compound profiles include:

- `Full stack with Chrome` â€” starts the ASP.NET Core API and Angular dev server, then opens Chrome.
- `Full stack with Edge` â€” starts the ASP.NET Core API and Angular dev server, then opens Edge.
- `Server only` â€” starts only the ASP.NET Core API.
- `Angular client only` â€” starts only the Angular dev server (which proxies `/api/*` to the API via `proxy.conf.js`).

### API only

```powershell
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

Build output is written to `librarymanagement.client/dist/librarymanagement.client/browser`.

## Available Routes

| Route | Purpose |
| --- | --- |
| `/<tenant>/login` | Authentication |
| `/<tenant>/overview` | Dashboard and operational overview |
| `/<tenant>/catalog` | Book catalog and inventory |
| `/<tenant>/members` | Member management |
| `/<tenant>/circulation` | Loan issue and return operations |
| `/<tenant>/holds` | Hold management |
| `/<tenant>/fines` | Fine management |
| `/<tenant>/settings` | Tenant settings |
| `/<tenant>/help` | Help placeholder |

Frontend routes use permission guards. A user may be authenticated but will not see or open pages whose required permission was not issued to their role.

## API Overview

Authentication and account routes are available under `/api/auth`:

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Register a member |
| `POST` | `/api/auth/login` | Login and receive tokens |
| `POST` | `/api/auth/refresh` | Rotate refresh token |
| `POST` | `/api/auth/logout` | Revoke a refresh token |
| `POST` | `/api/auth/forgot-password` | Request password reset |
| `POST` | `/api/auth/reset-password` | Reset password |
| `GET` | `/api/auth/me` | Get authenticated user identity |

Main operational routes include:

| Area | Example paths |
| --- | --- |
| Tenant | `/api/tenant/current` |
| Books | `/api/books`, `/api/books/{id}`, `/api/books/{id}/copies`, `/api/books/{id}/cover` |
| Members | `/api/members`, `/api/members/{id}`, `/api/members/{id}/link-user` |
| Loans | `/api/loans`, `/api/loans/{id}/return`, `/api/loans/{id}/renew`, `/api/loans/overdue` |
| Holds | `/api/holds`, `/api/holds/{id}`, `/api/books/{id}/holds` |
| Fines | `/api/fines`, `/api/members/{id}/fines`, `/api/fines/{id}/payments` |
| Member portal | `/api/me/summary`, `/api/me/borrows`, `/api/me/notices`, `/api/me/profile/otp` |
| Policies | `/api/circulation/policy` |
| Administration | `/api/admin/tenants`, `/api/admin/users/{id}/roles` |

The API includes health at `/health`. In Development, OpenAPI is exposed at `/openapi/v1.json`.

Tenant-specific API requests should include:

```text
X-Tenant: central
Authorization: Bearer <access-token>
```

Super-admin tenant operations can use `X-Super-Admin-Key` for routes that support key authentication.

## Testing

Run all .NET tests:

```powershell
dotnet test LibraryManagement.slnx
```

Run only the test project:

```powershell
dotnet test LibraryManagement.Tests/LibraryManagement.Tests.csproj
```

Run Angular tests:

```powershell
cd librarymanagement.client
npm test
```

The existing tenant isolation tests verify that:

- Querying as one tenant does not return another tenant's data.
- Saving an entity with another tenant's ID is rejected.

## Build for Production

Build the complete solution:

```powershell
dotnet publish LibraryManagement.Server/LibraryManagement.Server.csproj -c Release -o publish
```

Build the Angular client separately when needed:

```powershell
cd librarymanagement.client
npm run build
```

Production deployment checklist:

- Use HTTPS and valid certificates.
- Set `ASPNETCORE_ENVIRONMENT=Production`.
- Set a strong `Jwt:SigningKey` and `SuperAdminKey` via environment variables or a secret manager (never use `appsettings.Development.json` values).
- Set a dedicated PostgreSQL connection string and password.
- Pending EF Core migrations run automatically on startup (ensure the configured database user has schema migration permissions, or run `dotnet ef database update` during CI/CD).
- Serve the Angular production build (`ng build`) from the **same host** (copying/publishing the SPA output into the API's `wwwroot`). In local development, the Angular dev server proxies `/api/*` to the API via `proxy.conf.js`.
- Ensure `LibraryManagement.Server/storage` (used for local book cover uploads) is gitignored and backed up via a persistent volume or external storage in production.
- Configure subdomain DNS for every tenant (`X-Tenant` header fallback is disabled in production).
- Restrict CORS and forwarded-host/proxy settings as appropriate.

## Security and Tenant Isolation

- Tenant entities implement `ITenantOwned`.
- `TenantResolutionMiddleware` resolves an active tenant and sets `TenantContext`.
- EF Core global query filters restrict tenant-owned reads.
- `LibraryDbContext.SaveChangesAsync` rejects cross-tenant writes and assigns empty tenant IDs to the current tenant.
- ASP.NET Core Identity users are unique within a tenant.
- JWTs include tenant, role, and permission claims.
- Refresh tokens are stored and revocable.
- Password resets are logged only in Development.

## Troubleshooting

### The API cannot connect to PostgreSQL

- Confirm PostgreSQL is running.
- Confirm the database exists.
- Confirm the username and password.
- Verify `Database:Password` or `ConnectionStrings:DefaultConnection`.
- If PostgreSQL is running in a container or remote host, update the host and port.

### JWT authentication fails at startup

Set `Jwt:SigningKey` using user secrets or an environment variable. Use a value long enough to provide a strong symmetric signing key.

### A tenant returns `Tenant not found`

- Confirm the tenant exists and is active.
- Use `central` or `riverside` for the seeded tenants.
- For localhost testing, provide `X-Tenant: central` or `X-Tenant: riverside`.
- Subdomain resolution also works through hostnames such as `central.localhost`.

### Angular cannot call the API

- Confirm the API is running on one of the configured launch URLs.
- Confirm the Angular development proxy is targeting the same API.
- If starting the server and client separately, verify `ASPNETCORE_HTTPS_PORT` or `ASPNETCORE_URLS`.
- Confirm `X-Tenant` is present for tenant-scoped API calls.

### PowerShell reports that `npm.ps1` cannot be loaded

This occurs when PowerShell script execution is disabled. Allow locally created npm scripts for the current Windows user:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

For a temporary fix that applies only to the current terminal:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
```

Close and reopen PowerShell, then run npm from the Angular project directory:

```powershell
cd librarymanagement.client
npm start
```

### EF migrations cannot be found

Install `dotnet-ef` and run migration commands from the repository root. Use the repository project for migrations and the server project as the startup project.

### Password reset token is not emailed

Password reset delivery is not implemented. In Development, the reset token is written to the API logs. Copy it from the console and use `/api/auth/reset-password`.

## Contributing

1. Create a feature branch.
2. Keep changes scoped to one feature or bug fix.
3. Add or update migrations for EF Core model changes.
4. Add focused .NET or Angular tests.
5. Run the relevant test project and production builds.
6. Open a pull request with setup and verification notes.

## License

This project is licensed under the **MIT License**.
