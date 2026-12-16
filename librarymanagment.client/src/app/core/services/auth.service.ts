import { Injectable, computed, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';

export interface AuthTokensResponse {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAtUtc: string;
}

export interface AuthUserMe {
  id: string;
  email: string;
  tenantId: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly ACCESS_KEY = 'folio_access_token';
  private readonly REFRESH_KEY = 'folio_refresh_token';

  readonly accessToken = signal<string | null>(localStorage.getItem(this.ACCESS_KEY));
  readonly currentUser = signal<AuthUserMe | null>(null);
  readonly isAuthenticated = computed(() => !!this.accessToken());

  readonly permissions = computed<Set<string>>(() => {
    const token = this.accessToken();
    if (!token) return new Set<string>();
    try {
      const payloadJson = atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'));
      const payload = JSON.parse(payloadJson) as Record<string, unknown>;
      const raw = payload['permission'];
      if (Array.isArray(raw)) return new Set(raw.map(String));
      if (typeof raw === 'string') return new Set([raw]);
      return new Set<string>();
    } catch {
      return new Set<string>();
    }
  });

  hasPermission(permission: string): boolean {
    return this.permissions().has(permission);
  }

  constructor(private http: HttpClient) {
    if (this.accessToken()) {
      this.loadMe().subscribe({
        error: (err) => {
          if (err?.status === 401) {
            this.clearTokens();
          }
        }
      });
    }
  }

  register(payload: { email: string; password: string; firstName: string; lastName: string }): Observable<AuthTokensResponse> {
    return this.http.post<AuthTokensResponse>('/api/auth/register', payload).pipe(
      tap((res) => this.saveTokens(res))
    );
  }

  login(payload: { email: string; password: string }): Observable<AuthTokensResponse> {
    return this.http.post<AuthTokensResponse>('/api/auth/login', payload).pipe(
      tap((res) => this.saveTokens(res))
    );
  }

  refresh(): Observable<AuthTokensResponse> {
    const refreshToken = localStorage.getItem(this.REFRESH_KEY) ?? '';
    return this.http.post<AuthTokensResponse>('/api/auth/refresh', { refreshToken }).pipe(
      tap((res) => this.saveTokens(res))
    );
  }

  logout(): Observable<unknown> {
    const refreshToken = localStorage.getItem(this.REFRESH_KEY) ?? '';
    return this.http.post('/api/auth/logout', { refreshToken }).pipe(
      tap(() => this.clearTokens())
    );
  }

  forgotPassword(email: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>('/api/auth/forgot-password', { email });
  }

  resetPassword(payload: { email: string; token: string; newPassword: string }): Observable<{ message: string }> {
    return this.http.post<{ message: string }>('/api/auth/reset-password', payload);
  }

  loadMe(): Observable<AuthUserMe> {
    return this.http.get<AuthUserMe>('/api/auth/me').pipe(
      tap((me) => this.currentUser.set(me))
    );
  }

  getRefreshToken(): string | null {
    return localStorage.getItem(this.REFRESH_KEY);
  }

  clearTokens(): void {
    localStorage.removeItem(this.ACCESS_KEY);
    localStorage.removeItem(this.REFRESH_KEY);
    this.accessToken.set(null);
    this.currentUser.set(null);
  }

  private saveTokens(res: AuthTokensResponse): void {
    localStorage.setItem(this.ACCESS_KEY, res.accessToken);
    localStorage.setItem(this.REFRESH_KEY, res.refreshToken);
    this.accessToken.set(res.accessToken);
    this.loadMe().subscribe({ error: () => {} });
  }
}
