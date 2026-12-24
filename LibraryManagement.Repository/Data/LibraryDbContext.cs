using System.Linq.Expressions;
using LibraryManagement.Core.Entities;
using LibraryManagement.Core.Interfaces;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Repository.Data;

public class LibraryDbContext(
    DbContextOptions<LibraryDbContext> options,
    ITenantContext? tenantContext = null) : IdentityDbContext<AppUser, IdentityRole<Guid>, Guid>(options)
{
    private readonly ITenantContext? _tenantContext = tenantContext;

    public DbSet<Tenant> Tenants => Set<Tenant>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<Member> Members => Set<Member>();
    public DbSet<Book> Books => Set<Book>();
    public DbSet<BookCopy> BookCopies => Set<BookCopy>();
    public DbSet<Loan> Loans => Set<Loan>();
    public DbSet<CirculationPolicy> CirculationPolicies => Set<CirculationPolicy>();
    public DbSet<Hold> Holds => Set<Hold>();
    public DbSet<Fine> Fines => Set<Fine>();
    public DbSet<Notice> Notices => Set<Notice>();
    public DbSet<Announcement> Announcements => Set<Announcement>();
    public DbSet<RenewalRequest> RenewalRequests => Set<RenewalRequest>();
    public DbSet<ProfileOtp> ProfileOtps => Set<ProfileOtp>();
    public DbSet<AuditEntry> AuditEntries => Set<AuditEntry>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        var userEntity = modelBuilder.Entity<AppUser>();
        var existingUserNameIdx = userEntity.Metadata.GetIndexes()
            .FirstOrDefault(i => i.GetDatabaseName() == "UserNameIndex");
        if (existingUserNameIdx is not null) userEntity.Metadata.RemoveIndex(existingUserNameIdx);

        var existingEmailIdx = userEntity.Metadata.GetIndexes()
            .FirstOrDefault(i => i.GetDatabaseName() == "EmailIndex");
        if (existingEmailIdx is not null) userEntity.Metadata.RemoveIndex(existingEmailIdx);

        userEntity.HasIndex(u => new { u.TenantId, u.NormalizedUserName })
            .HasDatabaseName("UserNameIndex")
            .IsUnique();

        userEntity.HasIndex(u => new { u.TenantId, u.NormalizedEmail })
            .HasDatabaseName("EmailIndex")
            .IsUnique();

        modelBuilder.ApplyConfigurationsFromAssembly(typeof(LibraryDbContext).Assembly);

        foreach (var entityType in modelBuilder.Model.GetEntityTypes())
        {
            if (typeof(ITenantOwned).IsAssignableFrom(entityType.ClrType))
            {
                var parameter = Expression.Parameter(entityType.ClrType, "e");
                var tenantIdProp = Expression.Property(parameter, nameof(ITenantOwned.TenantId));
                var dbContextConst = Expression.Constant(this);
                var currentTenantIdProp = Expression.Property(dbContextConst, nameof(CurrentTenantId));
                var convertedTenantId = Expression.Convert(tenantIdProp, typeof(Guid?));
                var body = Expression.Equal(convertedTenantId, currentTenantIdProp);
                var lambda = Expression.Lambda(body, parameter);

                modelBuilder.Entity(entityType.ClrType).HasQueryFilter(lambda);
            }
        }

        modelBuilder.Entity<AuditEntry>().HasQueryFilter(a => (Guid?)a.TenantId == CurrentTenantId);
    }

    public Guid? CurrentTenantId => _tenantContext?.CurrentTenantId;

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        EnforceAuditImmutability();
        EnforceTenantOwnership();
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }

    public override Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
    {
        EnforceAuditImmutability();
        EnforceTenantOwnership();
        return base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
    }

    private void EnforceAuditImmutability()
    {
        foreach (var entry in ChangeTracker.Entries<AuditEntry>())
        {
            if (entry.State is EntityState.Modified or EntityState.Deleted)
            {
                throw new InvalidOperationException("Audit log entries are append-only and cannot be modified or deleted.");
            }
        }
    }

    private void EnforceTenantOwnership()
    {
        if (_tenantContext?.CurrentTenantId is not Guid currentTenantId)
        {
            return;
        }

        foreach (var entry in ChangeTracker.Entries<ITenantOwned>())
        {
            if (entry.State == EntityState.Added)
            {
                if (entry.Entity.TenantId == Guid.Empty)
                {
                    entry.Entity.TenantId = currentTenantId;
                }
                else if (entry.Entity.TenantId != currentTenantId)
                {
                    throw new UnauthorizedAccessException("Cannot create an entity for another tenant.");
                }
            }
            else if (entry.State is EntityState.Modified or EntityState.Deleted)
            {
                if (entry.Entity.TenantId != currentTenantId)
                {
                    throw new UnauthorizedAccessException("Cannot modify or delete an entity belonging to another tenant.");
                }
            }
        }
    }
}
