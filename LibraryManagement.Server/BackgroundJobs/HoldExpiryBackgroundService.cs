using LibraryManagement.Repository.Data;
using LibraryManagement.Repository.Tenancy;
using LibraryManagement.Service.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Server.BackgroundJobs;

public class HoldExpiryBackgroundService(
    IServiceScopeFactory scopeFactory,
    IHostApplicationLifetime lifetime,
    ILogger<HoldExpiryBackgroundService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!await WaitForApplicationStartAsync(stoppingToken))
        {
            return;
        }

        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(15));
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await RunExpiryPassAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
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

    private async Task<bool> WaitForApplicationStartAsync(CancellationToken stoppingToken)
    {
        if (lifetime.ApplicationStarted.IsCancellationRequested)
        {
            return true;
        }

        var tcs = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        await using var startedReg = lifetime.ApplicationStarted.Register(() => tcs.TrySetResult(true));
        await using var stoppingReg = stoppingToken.Register(() => tcs.TrySetResult(false));
        return await tcs.Task;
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
