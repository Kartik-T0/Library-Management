import '@angular/compiler';
import { HttpClient, HttpErrorResponse, HttpEvent, HttpHandler, HttpRequest, HttpResponse } from '@angular/common/http';
import { Observable, Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthInterceptor } from './auth.interceptor';
import { AuthService, AuthTokensResponse } from '../services/auth.service';

describe('AuthInterceptor', () => {
  let authService: AuthService;
  let interceptor: AuthInterceptor;
  let handler: MockHttpHandler;
  let refreshResult: Subject<AuthTokensResponse>;

  beforeEach(() => {
    sessionStorage.clear();
    refreshResult = new Subject<AuthTokensResponse>();
    authService = new AuthService({} as HttpClient);
    authService.accessToken.set('expired-access-token');

    vi.spyOn(authService, 'getRefreshToken').mockReturnValue('refresh-token');
    vi.spyOn(authService, 'refresh').mockReturnValue(refreshResult.asObservable());
    vi.spyOn(authService, 'clearTokens').mockImplementation(() => {});
    interceptor = new AuthInterceptor(authService);
    handler = new MockHttpHandler();
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  it('shares one refresh across concurrent unauthorized requests', () => {
    const responses: unknown[] = [];
    interceptor.intercept(new HttpRequest('GET', '/api/members'), handler)
      .subscribe((response) => responses.push(response));
    interceptor.intercept(new HttpRequest('GET', '/api/books'), handler)
      .subscribe((response) => responses.push(response));

    const initialRequests = handler.requests.filter(
      (request) => request.headers.get('Authorization') === 'Bearer expired-access-token'
    );
    expect(initialRequests).toHaveLength(2);
    expect(authService.refresh).toHaveBeenCalledTimes(1);

    refreshResult.next({
      accessToken: 'fresh-access-token',
      refreshToken: 'rotated-refresh-token',
      accessTokenExpiresAtUtc: ''
    });
    refreshResult.complete();

    const retries = handler.requests.filter(
      (request) => request.headers.get('Authorization') === 'Bearer fresh-access-token'
    );
    expect(retries).toHaveLength(2);

    expect(responses).toHaveLength(2);
    expect(authService.clearTokens).not.toHaveBeenCalled();
  });

  it('refreshes an expired token for the current-user request', () => {
    const responses: unknown[] = [];
    interceptor.intercept(new HttpRequest('GET', '/api/auth/me'), handler)
      .subscribe((response) => responses.push(response));

    expect(authService.refresh).toHaveBeenCalledTimes(1);
    refreshResult.next({
      accessToken: 'fresh-access-token',
      refreshToken: 'rotated-refresh-token',
      accessTokenExpiresAtUtc: ''
    });
    refreshResult.complete();

    expect(handler.requests).toHaveLength(2);
    expect(handler.requests[1].headers.get('Authorization')).toBe('Bearer fresh-access-token');
    expect(responses).toHaveLength(1);
    expect(authService.clearTokens).not.toHaveBeenCalled();
  });

  it('does not refresh failed login requests', () => {
    const errors: unknown[] = [];
    interceptor.intercept(new HttpRequest('POST', '/api/auth/login', {}), handler)
      .subscribe({ error: (error) => errors.push(error) });

    expect(errors).toHaveLength(1);
    expect(authService.refresh).not.toHaveBeenCalled();
  });

  it('clears tokens once when the shared refresh fails', () => {
    const errors: unknown[] = [];
    interceptor.intercept(new HttpRequest('GET', '/api/members'), handler)
      .subscribe({ error: (error) => errors.push(error) });
    interceptor.intercept(new HttpRequest('GET', '/api/books'), handler)
      .subscribe({ error: (error) => errors.push(error) });

    refreshResult.error(new Error('Refresh failed'));

    expect(errors).toHaveLength(2);
    expect(authService.refresh).toHaveBeenCalledTimes(1);
    expect(authService.clearTokens).toHaveBeenCalledTimes(1);
  });
});

class MockHttpHandler implements HttpHandler {
  readonly requests: HttpRequest<unknown>[] = [];

  handle(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
    this.requests.push(request);
    if (request.headers.get('Authorization') === 'Bearer fresh-access-token') {
      return of(new HttpResponse({ body: { ok: true } }));
    }

    return throwError(() => new HttpErrorResponse({ status: 401, statusText: 'Unauthorized' }));
  }
}
