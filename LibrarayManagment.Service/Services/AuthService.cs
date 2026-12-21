using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using LibrarayManagment.Core.Entities;
using LibrarayManagment.Core.Interfaces;
using LibrarayManagment.Core.Security;
using LibrarayManagment.Repository.Data;
using LibrarayManagment.Service.Interfaces;
using LibrarayManagment.Service.Options;
using LibrarayManagment.Service.Security;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace LibrarayManagment.Service.Services;

public class AuthService(
    UserManager<AppUser> userManager,
    LibraryDbContext db,
    ITenantContext tenantContext,
    IOptions<JwtOptions> jwtOptions) : IAuthService
{
    private readonly JwtOptions _jwt = jwtOptions.Value;

    private static string CapitalizeName(string value)
    {
        var trimmed = value.Trim();
        if (string.IsNullOrEmpty(trimmed)) return string.Empty;
        return string.Join(' ', trimmed.Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Select(w => char.ToUpperInvariant(w[0]) + (w.Length > 1 ? w[1..].ToLowerInvariant() : string.Empty)));
    }

    public async Task<AuthResult<AuthTokensResponse>> RegisterAsync(RegisterRequest request, CancellationToken ct = default)
    {
        if (tenantContext.CurrentTenantId is not Guid tenantId)
        {
            return AuthResult<AuthTokensResponse>.Fail("Tenant context is missing.", 400);
        }

        var trimmedEmail = request.Email.Trim();
        var normalizedEmail = trimmedEmail.ToUpperInvariant();
        var existingUser = await db.Users.FirstOrDefaultAsync(
            u => u.NormalizedEmail == normalizedEmail || u.NormalizedUserName == normalizedEmail, ct);
        if (existingUser is not null)
        {
            var hasMember = await db.Members.AnyAsync(
                m => m.UserId == existingUser.Id || m.Email.ToLower() == trimmedEmail.ToLower(), ct);
            var hasStaffRole = await (
                from ur in db.UserRoles
                join r in db.Roles on ur.RoleId equals r.Id
                where ur.UserId == existingUser.Id
                      && (r.Name == RoleNames.TenantAdmin || r.Name == RoleNames.Librarian)
                select ur.RoleId
            ).AnyAsync(ct);

            if (!hasMember && !hasStaffRole)
            {
                db.RefreshTokens.RemoveRange(db.RefreshTokens.Where(r => r.UserId == existingUser.Id));
                await db.SaveChangesAsync(ct);
                db.Users.Remove(existingUser);
                await db.SaveChangesAsync(ct);
            }
        }

        var user = new AppUser
        {
            Id = Guid.NewGuid(),
            TenantId = tenantId,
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

        var existingMember = await db.Members.FirstOrDefaultAsync(m => m.Email == user.Email, ct);
        if (existingMember is null)
        {
            var nextSeq = await GetNextSequenceNumberAsync(ct);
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
        var user = await userManager.FindByEmailAsync(request.Email.Trim());
        if (user is null)
        {
            return AuthResult<AuthTokensResponse>.Fail("Invalid email or password.", 401);
        }

        if (await userManager.IsLockedOutAsync(user))
        {
            return AuthResult<AuthTokensResponse>.Fail("Account is locked due to repeated failed login attempts. Try again later.", 423);
        }

        var validPassword = await userManager.CheckPasswordAsync(user, request.Password);
        if (!validPassword)
        {
            await userManager.AccessFailedAsync(user);
            if (await userManager.IsLockedOutAsync(user))
            {
                return AuthResult<AuthTokensResponse>.Fail("Account is locked due to repeated failed login attempts. Try again later.", 423);
            }
            return AuthResult<AuthTokensResponse>.Fail("Invalid email or password.", 401);
        }

        await userManager.ResetAccessFailedCountAsync(user);
        var tokens = await IssueTokensAsync(user, ct);
        return AuthResult<AuthTokensResponse>.Ok(tokens);
    }

    public async Task<AuthResult<AuthTokensResponse>> RefreshAsync(RefreshRequest request, CancellationToken ct = default)
    {
        var hash = HashToken(request.RefreshToken);
        var stored = await db.RefreshTokens.FirstOrDefaultAsync(r => r.TokenHash == hash, ct);

        if (stored is null || !stored.IsActive)
        {
            return AuthResult<AuthTokensResponse>.Fail("Invalid or expired refresh token.", 401);
        }

        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == stored.UserId, ct);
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
        var stored = await db.RefreshTokens.FirstOrDefaultAsync(r => r.TokenHash == hash, ct);
        if (stored is not null && stored.RevokedAtUtc is null)
        {
            stored.RevokedAtUtc = DateTime.UtcNow;
            await db.SaveChangesAsync(ct);
        }

        return AuthResult<bool>.Ok(true);
    }

    public async Task<AuthResult<string?>> RequestPasswordResetAsync(ForgotPasswordRequest request, CancellationToken ct = default)
    {
        var user = await userManager.FindByEmailAsync(request.Email.Trim());
        if (user is null)
        {
            return AuthResult<string?>.Ok(null);
        }

        var token = await userManager.GeneratePasswordResetTokenAsync(user);
        return AuthResult<string?>.Ok(token);
    }

    public async Task<AuthResult<bool>> ResetPasswordAsync(ResetPasswordRequest request, CancellationToken ct = default)
    {
        var user = await userManager.FindByEmailAsync(request.Email.Trim());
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
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(JwtRegisteredClaimNames.Email, user.Email ?? string.Empty),
            new("name", $"{user.FirstName} {user.LastName}".Trim()),
            new("tenant_id", user.TenantId.ToString()),
            new("tenant_subdomain", tenantContext.TenantSubdomain ?? string.Empty)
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

    private async Task<int> GetNextSequenceNumberAsync(CancellationToken ct)
    {
        var ids = await db.Members
            .AsNoTracking()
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
