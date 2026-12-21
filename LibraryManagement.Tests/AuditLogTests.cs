using System.Text.Json;
using LibrarayManagment.Core.Entities;
using LibrarayManagment.Core.Enums;
using LibrarayManagment.Core.Interfaces;
using LibrarayManagment.Repository.Auditing;
using LibrarayManagment.Repository.Data;
using LibrarayManagment.Repository.Tenancy;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Tests;

public class AuditLogTests
{
    private class TestCurrentUserContext(Guid? userId, string? userName, bool isAuthenticated) : ICurrentUserContext
    {
        public Guid? UserId => userId;
        public string? UserName => userName;
        public bool IsAuthenticatedRequest => isAuthenticated;
    }

    private static LibraryDbContext CreateDb(
        string dbName,
        ITenantContext tenantContext,
        ICurrentUserContext currentUserContext)
    {
        var interceptor = new AuditSaveChangesInterceptor(tenantContext, currentUserContext);
        var options = new DbContextOptionsBuilder<LibraryDbContext>()
            .UseInMemoryDatabase(dbName)
            .AddInterceptors(interceptor)
            .Options;

        return new LibraryDbContext(options, tenantContext);
    }

    [Fact]
    public async Task UpdatingBook_CreatesSingleAuditRow_WithOnlyChangedFields_AndValidHashChain()
    {
        var dbName = Guid.NewGuid().ToString();
        var tenantId = Guid.Parse("11111111-1111-1111-1111-111111111111");
        var userId = Guid.NewGuid();

        var tenantCtx = new TenantContext();
        tenantCtx.SetTenant(tenantId, "central");
        var userCtx = new TestCurrentUserContext(userId, "Alex Admin", true);

        await using var db = CreateDb(dbName, tenantCtx, userCtx);

        var book = new Book
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            Title = "Dune",
            Author = "Frank Herbert",
            Isbn = "9780441172719",
            Category = "Sci-Fi",
            CreatedAtUtc = DateTime.UtcNow,
            UpdatedAtUtc = DateTime.UtcNow
        };

        db.Books.Add(book);
        await db.SaveChangesAsync();

        book.Title = "Dune (Deluxe)";
        await db.SaveChangesAsync();

        var audits = await db.AuditEntries
            .OrderBy(a => a.ChangedOnUtc)
            .ToListAsync();

        Assert.Equal(2, audits.Count);
        var created = audits[0];
        var updated = audits[1];

        Assert.Equal(AuditAction.Created, created.Action);
        Assert.Equal(string.Empty, created.PreviousHash);
        Assert.Equal(AuditHashHelper.ComputeEntryHash(created), created.EntryHash);

        Assert.Equal(AuditAction.Updated, updated.Action);
        Assert.Equal(created.EntryHash, updated.PreviousHash);
        Assert.Equal(AuditHashHelper.ComputeEntryHash(updated), updated.EntryHash);
        Assert.Equal("Alex Admin", updated.UserName);

        using var doc = JsonDocument.Parse(updated.ChangesJson!);
        Assert.True(doc.RootElement.TryGetProperty("Title", out var titleDiff));
        Assert.Equal("Dune", titleDiff.GetProperty("before").GetString());
        Assert.Equal("Dune (Deluxe)", titleDiff.GetProperty("after").GetString());
        Assert.False(doc.RootElement.TryGetProperty("Author", out _));
    }

    [Fact]
    public async Task ModifyingOrDeletingAuditEntry_IsRejectedByDbContext()
    {
        var dbName = Guid.NewGuid().ToString();
        var tenantId = Guid.Parse("11111111-1111-1111-1111-111111111111");

        var tenantCtx = new TenantContext();
        tenantCtx.SetTenant(tenantId, "central");
        var userCtx = new TestCurrentUserContext(Guid.NewGuid(), "Alex Admin", true);

        await using var db = CreateDb(dbName, tenantCtx, userCtx);

        db.Books.Add(new Book
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
            Title = "1984",
            Author = "George Orwell",
            Isbn = "9780451524935",
            Category = "Fiction",
            CreatedAtUtc = DateTime.UtcNow,
            UpdatedAtUtc = DateTime.UtcNow
        });
        await db.SaveChangesAsync();

        var audit = await db.AuditEntries.FirstAsync();
        audit.UserName = "Tampered";
        await Assert.ThrowsAsync<InvalidOperationException>(() => db.SaveChangesAsync());

        db.Entry(audit).State = EntityState.Deleted;
        await Assert.ThrowsAsync<InvalidOperationException>(() => db.SaveChangesAsync());
    }

    [Fact]
    public async Task AuditEntries_AreIsolatedPerTenant_AndSkipUnauthenticatedBackgroundWork()
    {
        var dbName = Guid.NewGuid().ToString();
        var tenantA = Guid.Parse("11111111-1111-1111-1111-111111111111");
        var tenantB = Guid.Parse("22222222-2222-2222-2222-222222222222");

        var tenantCtx = new TenantContext();
        tenantCtx.SetTenant(tenantA, "central");

        // Unauthenticated background work should not record audit rows (Rule 14)
        await using (var bgDb = CreateDb(dbName, tenantCtx, new TestCurrentUserContext(null, null, false)))
        {
            bgDb.Books.Add(new Book
            {
                Id = Guid.NewGuid(),
                TenantId = tenantA,
                Title = "System Book",
                Author = "System",
                Isbn = "0000000000001",
                Category = "System",
                CreatedAtUtc = DateTime.UtcNow,
                UpdatedAtUtc = DateTime.UtcNow
            });
            await bgDb.SaveChangesAsync();
            Assert.Empty(await bgDb.AuditEntries.ToListAsync());
        }

        // Authenticated change in Tenant A creates an audit row
        await using (var dbA = CreateDb(dbName, tenantCtx, new TestCurrentUserContext(Guid.NewGuid(), "Central Admin", true)))
        {
            dbA.Books.Add(new Book
            {
                Id = Guid.NewGuid(),
                TenantId = tenantA,
                Title = "Central Book",
                Author = "Author A",
                Isbn = "0000000000002",
                Category = "Fiction",
                CreatedAtUtc = DateTime.UtcNow,
                UpdatedAtUtc = DateTime.UtcNow
            });
            await dbA.SaveChangesAsync();
            Assert.Single(await dbA.AuditEntries.ToListAsync());
        }

        // Tenant B cannot see Tenant A's audit row
        tenantCtx.SetTenant(tenantB, "riverside");
        await using (var dbB = CreateDb(dbName, tenantCtx, new TestCurrentUserContext(Guid.NewGuid(), "Riverside Admin", true)))
        {
            Assert.Empty(await dbB.AuditEntries.ToListAsync());
        }
    }
}
