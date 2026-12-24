using LibraryManagement.Core.Interfaces;
using LibraryManagement.Repository.Data;
using LibraryManagement.Repository.Tenancy;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Tests;

public class TenantIsolationTests
{
    private class DummyTenantItem : ITenantOwned
    {
        public Guid Id { get; set; }
        public Guid TenantId { get; set; }
        public string Title { get; set; } = string.Empty;
    }

    private class TestLibraryDbContext(
        DbContextOptions<LibraryDbContext> options,
        ITenantContext tenantContext) : LibraryDbContext(options, tenantContext)
    {
        public DbSet<DummyTenantItem> DummyItems => Set<DummyTenantItem>();
    }

    [Fact]
    public async Task Query_AsTenantB_DoesNotReturn_TenantAData()
    {
        var dbName = Guid.NewGuid().ToString();
        var tenantA = Guid.Parse("11111111-1111-1111-1111-111111111111");
        var tenantB = Guid.Parse("22222222-2222-2222-2222-222222222222");

        var options = new DbContextOptionsBuilder<LibraryDbContext>()
            .UseInMemoryDatabase(dbName)
            .Options;

        var tenantContext = new TenantContext();
        tenantContext.SetTenant(tenantA, "central");

        await using (var dbA = new TestLibraryDbContext(options, tenantContext))
        {
            dbA.DummyItems.Add(new DummyTenantItem { Id = Guid.NewGuid(), Title = "Tenant A Item" });
            await dbA.SaveChangesAsync();
            Assert.Single(await dbA.DummyItems.ToListAsync());
        }

        tenantContext.SetTenant(tenantB, "riverside");

        await using (var dbB = new TestLibraryDbContext(options, tenantContext))
        {
            var itemsForB = await dbB.DummyItems.ToListAsync();
            Assert.Empty(itemsForB);
        }
    }

    [Fact]
    public async Task SaveChanges_AsTenantB_RejectsCrossTenantWrite()
    {
        var dbName = Guid.NewGuid().ToString();
        var tenantA = Guid.Parse("11111111-1111-1111-1111-111111111111");
        var tenantB = Guid.Parse("22222222-2222-2222-2222-222222222222");

        var options = new DbContextOptionsBuilder<LibraryDbContext>()
            .UseInMemoryDatabase(dbName)
            .Options;

        var tenantContext = new TenantContext();
        tenantContext.SetTenant(tenantB, "riverside");

        await using var dbB = new TestLibraryDbContext(options, tenantContext);
        dbB.DummyItems.Add(new DummyTenantItem
        {
            Id = Guid.NewGuid(),
            TenantId = tenantA,
            Title = "Spoofed Tenant A Item"
        });

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => dbB.SaveChangesAsync());
    }
}
