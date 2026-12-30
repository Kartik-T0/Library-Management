using System.ComponentModel.DataAnnotations;

namespace LibraryManagement.Service.Interfaces;

public record RegisterRequest(
    [Required, EmailAddress] string Email,
    [Required, MinLength(8)] string Password,
    [Required, MaxLength(100)] string FirstName,
    [Required, MaxLength(100)] string LastName);

public record LoginRequest(
    [Required, EmailAddress] string Email,
    [Required] string Password);

public record RefreshRequest([Required] string RefreshToken);

public record LogoutRequest([Required] string RefreshToken);

public record ForgotPasswordRequest([Required, EmailAddress] string Email);

public record ResetPasswordRequest(
    [Required, EmailAddress] string Email,
    [Required] string Token,
    [Required, MinLength(8)] string NewPassword);

public record ChangePasswordRequest(
    [Required] string CurrentPassword,
    [Required, MinLength(8)] string NewPassword);

public record AuthTokensResponse(string AccessToken, string RefreshToken, DateTime AccessTokenExpiresAtUtc, bool MustChangePassword = false);

public record AuthResult<T>(bool Succeeded, T? Data = default, string? Error = null, int StatusCode = 200)
{
    public static AuthResult<T> Ok(T data) => new(true, data, null, 200);
    public static AuthResult<T> Fail(string error, int statusCode = 400) => new(false, default, error, statusCode);
}

public interface IAuthService
{
    Task<AuthResult<AuthTokensResponse>> RegisterAsync(RegisterRequest request, CancellationToken ct = default);
    Task<AuthResult<AuthTokensResponse>> LoginAsync(LoginRequest request, CancellationToken ct = default);
    Task<AuthResult<AuthTokensResponse>> RefreshAsync(RefreshRequest request, CancellationToken ct = default);
    Task<AuthResult<bool>> LogoutAsync(LogoutRequest request, CancellationToken ct = default);
    Task<AuthResult<string?>> RequestPasswordResetAsync(ForgotPasswordRequest request, CancellationToken ct = default);
    Task<AuthResult<bool>> ResetPasswordAsync(ResetPasswordRequest request, CancellationToken ct = default);
    Task<AuthResult<bool>> ChangePasswordAsync(Guid userId, ChangePasswordRequest request, CancellationToken ct = default);
}
