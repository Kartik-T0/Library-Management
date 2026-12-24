namespace LibraryManagement.Service.Interfaces;

public record RegisterRequest(string Email, string Password, string FirstName, string LastName);
public record LoginRequest(string Email, string Password);
public record RefreshRequest(string RefreshToken);
public record LogoutRequest(string RefreshToken);
public record ForgotPasswordRequest(string Email);
public record ResetPasswordRequest(string Email, string Token, string NewPassword);

public record AuthTokensResponse(string AccessToken, string RefreshToken, DateTime AccessTokenExpiresAtUtc);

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
}
