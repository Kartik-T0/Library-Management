using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using LibraryManagement.Core.Entities;
using LibraryManagement.Core.Interfaces;
using LibraryManagement.Core.Security;
using LibraryManagement.Repository.Data;
using LibraryManagement.Service.Interfaces;
using LibraryManagement.Service.Options;
using LibraryManagement.Service.Security;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace LibraryManagement.Service.Services;

public class AuthService(
    UserManager<AppUser> userManager,
    LibraryDbContext db,
    ITenantContext tenantContext,
    IOptions<JwtOptions> jwtOptions) : IAuthService
{
    private readonly JwtOptions _jwt = jwtOptions.Value;

    /// <summary>User claim set when staff create an account with a temporary password; removed once the user sets their own.</summary>
    public const string MustChangePasswordClaim = "must_change_password";

    private static string CapitalizeName(string value)
    {
        var trimmed = value.Trim();
        if (string.IsNullOrEmpty(trimmed)) return string.Empty;
        return string.Join(' ', trimmed.Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Select(w => char.ToUpperInvariant(w[0]) + (w.Length > 1 ? w[1..].ToLowerInvariant() : string.Empty)));
    }

    public async Task<AuthResult<AuthTokensResponse>> RegisterAsync(RegisterRequest request, CancellationToken ct = default)
    {
        var tenantId = tenantContext.CurrentTenantId
            ?? await db.Tenants.AsNoTracking()
                .Where(t => t.IsActive)
                .OrderByDescending(t => t.Subdomain == "central")
                .Select(t => (Guid?)t.Id)
                .FirstOrDefaultAsync(ct);

        if (tenantId is not Guid resolvedTenantId)
        {
            return AuthResult<AuthTokensResponse>.Fail("Tenant context is missing.", 400);
        }

        var trimmedEmail = request.Email.Trim();
        var normalizedEmail = trimmedEmail.ToUpperInvariant();
        var existingUser = await db.Users.IgnoreQueryFilters().FirstOrDefaultAsync(
            u => u.TenantId == resolvedTenantId
                 && (u.NormalizedEmail == normalizedEmail || u.NormalizedUserName == normalizedEmail), ct);
        if (existingUser is not null)
        {
            var hasMember = await db.Members.IgnoreQueryFilters().AnyAsync(
                m => m.TenantId == resolvedTenantId
                     && (m.UserId == existingUser.Id || m.Email.ToLower() == trimmedEmail.ToLower()), ct);
            var hasStaffRole = await (
                from ur in db.UserRoles
                join r in db.Roles on ur.RoleId equals r.Id
                where ur.UserId == existingUser.Id
                      && (r.Name == RoleNames.TenantAdmin || r.Name == RoleNames.Librarian)
                select ur.RoleId
            ).AnyAsync(ct);

            if (!hasMember && !hasStaffRole)
            {
                db.RefreshTokens.RemoveRange(db.RefreshTokens.IgnoreQueryFilters().Where(r => r.UserId == existingUser.Id));
                await db.SaveChangesAsync(ct);
                db.Users.Remove(existingUser);
                await db.SaveChangesAsync(ct);
            }
        }

        var user = new AppUser
        {
            Id = Guid.NewGuid(),
            TenantId = resolvedTenantId,
            UserName = trimmedEmail,
            Email = trimmedEmail,
            FirstName = CapitalizeName(request.FirstName),
            LastName = CapitalizeName(request.LastName),
            CreatedAtUtc = DateTime.UtcNow
        };

        var result = await userManager.CreateAsync(user, request.Password);
        if (!result.Succeeded)
        {
            var errors = string.Join("; ", result.Errors.Select(e => e.Description));

            return AuthResult<AuthTokensResponse>.Fail(errors, 400);
        }

        await userManager.AddToRoleAsync(user, RoleNames.Member);

        var existingMember = await db.Members.IgnoreQueryFilters()
            .FirstOrDefaultAsync(m => m.TenantId == resolvedTenantId && m.Email == user.Email, ct);
        if (existingMember is null)
        {
            var nextSeq = await GetNextSequenceNumberAsync(resolvedTenantId, ct);
            var now = DateTime.UtcNow;
            db.Members.Add(new Member
            {
                Id = Guid.NewGuid(),
                TenantId = user.TenantId,
                UserId = user.Id,
                MembershipId = $"MEM-{nextSeq:D4}",
                FirstName = user.FirstName,
                LastName = user.LastName,
                Email = user.Email ?? string.Empty,
                Phone = string.Empty,
                Status = Core.Enums.MemberStatus.Active,
                JoinedOnUtc = now,
                ExpiresOnUtc = now.AddYears(1),
                CreatedAtUtc = now,
                UpdatedAtUtc = now
            });
            await db.SaveChangesAsync(ct);
        }
        else if (existingMember.UserId is null)
        {
            existingMember.UserId = user.Id;
            await db.SaveChangesAsync(ct);
        }

        var tokens = await IssueTokensAsync(user, ct);

        return AuthResult<AuthTokensResponse>.Ok(tokens);
    }

    public async Task<AuthResult<AuthTokensResponse>> LoginAsync(LoginRequest request, CancellationToken ct = default)
    {
        var normalizedEmail = request.Email.Trim().ToUpperInvariant();
        var candidates = await db.Users
            .IgnoreQueryFilters()
            .Where(u => u.NormalizedEmail == normalizedEmail)
            .ToListAsync(ct);

        if (candidates.Count == 0)
        {
            return AuthResult<AuthTokensResponse>.Fail("Invalid email or password.", 401);
        }

        AppUser? matchedUser = null;
        var anyLockedOut = false;
        foreach (var candidate in candidates)
        {
            if (await userManager.IsLockedOutAsync(candidate))
            {
                anyLockedOut = true;
                continue;
            }

            if (await userManager.CheckPasswordAsync(candidate, request.Password))
            {
                matchedUser = candidate;
                break;
            }

            await userManager.AccessFailedAsync(candidate);
            if (await userManager.IsLockedOutAsync(candidate))
            {
                anyLockedOut = true;
            }
        }

        if (matchedUser is null)
        {
            return anyLockedOut
                ? AuthResult<AuthTokensResponse>.Fail("Account is locked due to repeated failed login attempts. Try again later.", 423)
                : AuthResult<AuthTokensResponse>.Fail("Invalid email or password.", 401);
        }

        await userManager.ResetAccessFailedCountAsync(matchedUser);
        var tokens = await IssueTokensAsync(matchedUser, ct);
        var userClaims = await userManager.GetClaimsAsync(matchedUser);
        var mustChange = userClaims.Any(c => c.Type == MustChangePasswordClaim && c.Value == "true");
        return AuthResult<AuthTokensResponse>.Ok(tokens with { MustChangePassword = mustChange });
    }

    public async Task<AuthResult<AuthTokensResponse>> RefreshAsync(RefreshRequest request, CancellationToken ct = default)
    {
        var hash = HashToken(request.RefreshToken);
        var stored = await db.RefreshTokens
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(r => r.TokenHash == hash, ct);

        if (stored is null || !stored.IsActive)
        {
            return AuthResult<AuthTokensResponse>.Fail("Invalid or expired refresh token.", 401);
        }

        var user = await db.Users
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(u => u.Id == stored.UserId, ct);
        if (user is null)
        {
            return AuthResult<AuthTokensResponse>.Fail("User not found.", 401);
        }

        var (newRawRefresh, newHash, newExpires) = CreateRefreshTokenData();
        stored.RevokedAtUtc = DateTime.UtcNow;
        stored.ReplacedByTokenHash = newHash;

        db.RefreshTokens.Add(new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            TenantId = user.TenantId,
            TokenHash = newHash,
            ExpiresAtUtc = newExpires,
            CreatedAtUtc = DateTime.UtcNow
        });

        await db.SaveChangesAsync(ct);

        var (accessToken, accessExpires) = await GenerateJwtAsync(user);
        return AuthResult<AuthTokensResponse>.Ok(new AuthTokensResponse(accessToken, newRawRefresh, accessExpires));
    }

    public async Task<AuthResult<bool>> LogoutAsync(LogoutRequest request, CancellationToken ct = default)
    {
        var hash = HashToken(request.RefreshToken);
        var stored = await db.RefreshTokens
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(r => r.TokenHash == hash, ct);
        if (stored is not null && stored.RevokedAtUtc is null)
        {
            stored.RevokedAtUtc = DateTime.UtcNow;
            await db.SaveChangesAsync(ct);
        }

        return AuthResult<bool>.Ok(true);
    }

    public async Task<AuthResult<string?>> RequestPasswordResetAsync(ForgotPasswordRequest request, CancellationToken ct = default)
    {
        var normalizedEmail = request.Email.Trim().ToUpperInvariant();
        var user = await db.Users
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(u => u.NormalizedEmail == normalizedEmail, ct);
        if (user is null)
        {
            return AuthResult<string?>.Ok(null);
        }

        var token = await userManager.GeneratePasswordResetTokenAsync(user);
        return AuthResult<string?>.Ok(token);
    }

    public async Task<AuthResult<bool>> ResetPasswordAsync(ResetPasswordRequest request, CancellationToken ct = default)
    {
        var normalizedEmail = request.Email.Trim().ToUpperInvariant();
        var user = await db.Users
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(u => u.NormalizedEmail == normalizedEmail, ct);
        if (user is null)
        {
            return AuthResult<bool>.Fail("Invalid password reset request.", 400);
        }

        var result = await userManager.ResetPasswordAsync(user, request.Token, request.NewPassword);
        if (!result.Succeeded)
        {
            var errors = string.Join("; ", result.Errors.Select(e => e.Description));
            return AuthResult<bool>.Fail(errors, 400);
        }

        return AuthResult<bool>.Ok(true);
    }

    public async Task<AuthResult<bool>> ChangePasswordAsync(Guid userId, ChangePasswordRequest request, CancellationToken ct = default)
    {
        var user = await userManager.FindByIdAsync(userId.ToString());
        if (user is null)
        {
            return AuthResult<bool>.Fail("User not found.", 404);
        }

        var res = await userManager.ChangePasswordAsync(user, request.CurrentPassword, request.NewPassword);
        if (!res.Succeeded)
        {
            var err = string.Join(" ", res.Errors.Select(e => e.Description));
            return AuthResult<bool>.Fail(string.IsNullOrWhiteSpace(err) ? "Could not change password." : err, 400);
        }

        var existingClaims = await userManager.GetClaimsAsync(user);
        foreach (var c in existingClaims.Where(c => c.Type == MustChangePasswordClaim))
        {
            await userManager.RemoveClaimAsync(user, c);
        }

        return AuthResult<bool>.Ok(true);
    }

    private async Task<AuthTokensResponse> IssueTokensAsync(AppUser user, CancellationToken ct)
    {
        var (accessToken, accessExpires) = await GenerateJwtAsync(user);
        var (rawRefresh, hash, refreshExpires) = CreateRefreshTokenData();

        db.RefreshTokens.Add(new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            TenantId = user.TenantId,
            TokenHash = hash,
            ExpiresAtUtc = refreshExpires,
            CreatedAtUtc = DateTime.UtcNow
        });
        await db.SaveChangesAsync(ct);

        return new AuthTokensResponse(accessToken, rawRefresh, accessExpires);
    }

    private async Task<(string Token, DateTime ExpiresAtUtc)> GenerateJwtAsync(AppUser user)
    {
        var roles = await userManager.GetRolesAsync(user);
        var subdomain = tenantContext.TenantSubdomain;
        if (string.IsNullOrWhiteSpace(subdomain))
        {
            subdomain = await db.Tenants
                .AsNoTracking()
                .Where(t => t.Id == user.TenantId)
                .Select(t => t.Subdomain)
                .FirstOrDefaultAsync() ?? string.Empty;
        }

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(JwtRegisteredClaimNames.Email, user.Email ?? string.Empty),
            new("name", $"{user.FirstName} {user.LastName}".Trim()),
            new("tenant_id", user.TenantId.ToString()),
            new("tenant_subdomain", subdomain)
        };

        foreach (var role in roles)
        {
            claims.Add(new Claim(ClaimTypes.Role, role));
        }

        foreach (var permission in RolePermissionMap.GetPermissionsForRoles(roles))
        {
            claims.Add(new Claim(Permissions.ClaimType, permission));
        }

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_jwt.SigningKey));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
        var expires = DateTime.UtcNow.AddMinutes(_jwt.AccessTokenMinutes);

        var jwt = new JwtSecurityToken(
            issuer: _jwt.Issuer,
            audience: _jwt.Audience,
            claims: claims,
            expires: expires,
            signingCredentials: creds);

        return (new JwtSecurityTokenHandler().WriteToken(jwt), expires);
    }

    private (string RawToken, string Hash, DateTime ExpiresAtUtc) CreateRefreshTokenData()
    {
        var bytes = RandomNumberGenerator.GetBytes(64);
        var raw = Convert.ToBase64String(bytes);
        return (raw, HashToken(raw), DateTime.UtcNow.AddDays(_jwt.RefreshTokenDays));
    }

    private async Task<int> GetNextSequenceNumberAsync(Guid tenantId, CancellationToken ct)
    {
        var ids = await db.Members
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(m => m.TenantId == tenantId)
            .Select(m => m.MembershipId)
            .ToListAsync(ct);

        var max = 0;
        foreach (var id in ids)
        {
            if (id.StartsWith("MEM-", StringComparison.OrdinalIgnoreCase)
                && int.TryParse(id.AsSpan(4), out var num)
                && num > max)
            {
                max = num;
            }
        }

        return max + 1;
    }

    private static string HashToken(string rawToken)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(rawToken));
        return Convert.ToHexString(bytes);
    }
}
