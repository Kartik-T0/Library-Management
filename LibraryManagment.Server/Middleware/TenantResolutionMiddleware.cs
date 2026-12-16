using LibrarayManagment.Repository.Data;
using LibrarayManagment.Repository.Tenancy;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagment.Server.Middleware;

public class TenantResolutionMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context, LibraryDbContext db, TenantContext tenantContext)
    {
        var path = context.Request.Path;

        if (path.StartsWithSegments("/health") || path.StartsWithSegments("/api/admin"))
        {
            await next(context);
            return;
        }

        var subdomain = ResolveSubdomain(context);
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
