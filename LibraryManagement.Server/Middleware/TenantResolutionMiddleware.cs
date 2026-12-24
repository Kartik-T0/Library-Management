using System.Security.Claims;
using LibraryManagement.Repository.Data;
using LibraryManagement.Repository.Tenancy;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Server.Middleware;

public class TenantResolutionMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context, LibraryDbContext db, TenantContext tenantContext)
    {
        var path = context.Request.Path;

        // 1. Authenticated requests: resolve tenant directly from validated JWT claims
        if (context.User.Identity?.IsAuthenticated == true)
        {
            var tenantIdClaim = context.User.FindFirstValue("tenant_id");
            if (Guid.TryParse(tenantIdClaim, out var tenantId))
            {
                var jwtSubdomain = context.User.FindFirstValue("tenant_subdomain");
                if (string.IsNullOrWhiteSpace(jwtSubdomain))
                {
                    jwtSubdomain = await db.Tenants
                        .AsNoTracking()
                        .Where(t => t.Id == tenantId && t.IsActive)
                        .Select(t => t.Subdomain)
                        .FirstOrDefaultAsync(context.RequestAborted);
                }

                if (!string.IsNullOrWhiteSpace(jwtSubdomain))
                {
                    tenantContext.SetTenant(tenantId, jwtSubdomain);
                    await next(context);
                    return;
                }
            }
        }

        // 2. Non-API routes (SPA fallback/static) and public auth/health/admin endpoints bypass strict tenant requirement
        var isPublicBypass =
            !path.StartsWithSegments("/api") ||
            path.StartsWithSegments("/health") ||
            path.StartsWithSegments("/api/admin") ||
            path.StartsWithSegments("/api/auth") ||
            path.StartsWithSegments("/api/tenant/list");

        var subdomain = ResolveSubdomain(context);
        if (isPublicBypass)
        {
            if (!string.IsNullOrWhiteSpace(subdomain))
            {
                var optionalTenant = await db.Tenants
                    .AsNoTracking()
                    .FirstOrDefaultAsync(t => t.Subdomain == subdomain && t.IsActive, context.RequestAborted);
                if (optionalTenant is not null)
                {
                    tenantContext.SetTenant(optionalTenant.Id, optionalTenant.Subdomain);
                }
            }

            await next(context);
            return;
        }

        // 3. Unauthenticated tenant-scoped API calls still require a valid host subdomain or X-Tenant header
        if (string.IsNullOrWhiteSpace(subdomain))
        {
            context.Response.StatusCode = StatusCodes.Status404NotFound;
            await context.Response.WriteAsJsonAsync(new { error = "Tenant not found." });
            return;
        }

        var tenant = await db.Tenants
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Subdomain == subdomain && t.IsActive, context.RequestAborted);

        if (tenant is null)
        {
            context.Response.StatusCode = StatusCodes.Status404NotFound;
            await context.Response.WriteAsJsonAsync(new { error = "Tenant not found." });
            return;
        }

        tenantContext.SetTenant(tenant.Id, tenant.Subdomain);
        await next(context);
    }

    private static string? ResolveSubdomain(HttpContext context)
    {
        var host = context.Request.Host.Host;
        if (!string.IsNullOrWhiteSpace(host))
        {
            var parts = host.Split('.', StringSplitOptions.RemoveEmptyEntries);
            // e.g. central.localhost -> ["central", "localhost"] or central.example.com -> ["central", "example", "com"]
            if (parts.Length >= 2 && !string.Equals(parts[0], "www", StringComparison.OrdinalIgnoreCase) && !System.Net.IPAddress.TryParse(host, out _))
            {
                return parts[0].ToLowerInvariant();
            }
        }

        if (context.Request.Headers.TryGetValue("X-Tenant", out var headerVal))
        {
            var raw = headerVal.ToString().Trim().ToLowerInvariant();
            if (!string.IsNullOrWhiteSpace(raw))
            {
                return raw;
            }
        }

        return null;
    }
}
