using LibraryManagement.Repository.Data;
using LibraryManagement.Repository.Tenancy;
using LibraryManagement.Service.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Server.BackgroundJobs;

public class HoldExpiryBackgroundService(
    IServiceScopeFactory scopeFactory,
    ILogger<HoldExpiryBackgroundService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(15));
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await RunExpiryPassAsync(stoppingToken);
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Error while expiring overdue holds.");
            }

            try
            {
                await timer.WaitForNextTickAsync(stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
    }

    private async Task RunExpiryPassAsync(CancellationToken ct)
    {
        using var rootScope = scopeFactory.CreateScope();
        var rootDb = rootScope.ServiceProvider.GetRequiredService<LibraryDbContext>();
        var tenants = await rootDb.Tenants
            .AsNoTracking()
            .Where(t => t.IsActive)
            .Select(t => new { t.Id, t.Subdomain })
            .ToListAsync(ct);

        foreach (var t in tenants)
        {
            using var tenantScope = scopeFactory.CreateScope();
            var tenantContext = tenantScope.ServiceProvider.GetRequiredService<TenantContext>();
            tenantContext.SetTenant(t.Id, t.Subdomain);

            var holdService = tenantScope.ServiceProvider.GetRequiredService<IHoldService>();
            var expiredCount = await holdService.ExpireOverdueHoldsAsync(ct);
            if (expiredCount > 0)
            {
                logger.LogInformation("Expired {Count} holds for tenant {Subdomain}.", expiredCount, t.Subdomain);
            }
        }
    }
}
