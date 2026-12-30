import { Injectable, computed, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';

export interface AuthTokensResponse {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAtUtc: string;
  mustChangePassword?: boolean;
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

  readonly accessToken = signal<string | null>(sessionStorage.getItem(this.ACCESS_KEY));
  readonly currentUser = signal<AuthUserMe | null>(null);
  readonly isAuthenticated = computed(() => {
    const token = this.accessToken();
    if (!token) return false;
    const exp = this.jwtPayload()?.['exp'];
    if (typeof exp === 'number' && exp * 1000 <= Date.now()) {
      return false;
    }
    return true;
  });

  private readonly jwtPayload = computed<Record<string, unknown> | null>(() => {
    const token = this.accessToken();
    if (!token) return null;
    try {
      const payloadJson = atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'));
      return JSON.parse(payloadJson) as Record<string, unknown>;
    } catch {
      return null;
    }
  });

  readonly jwtEmail = computed<string | null>(() => {
    const p = this.jwtPayload();
    const email = p?.['email'];
    return typeof email === 'string' && email.length > 0 ? email : null;
  });

  readonly jwtName = computed<string | null>(() => {
    const p = this.jwtPayload();
    const name = p?.['name'];
    return typeof name === 'string' && name.trim().length > 0 ? name.trim() : null;
  });

  readonly jwtTenantSubdomain = computed<string | null>(() => {
    const p = this.jwtPayload();
    const sub = p?.['tenant_subdomain'];
    return typeof sub === 'string' && sub.trim().length > 0 ? sub.trim().toLowerCase() : null;
  });

  readonly roleLabel = computed<string>(() => {
    if (!this.isAuthenticated()) return 'Not signed in';
    const p = this.jwtPayload();
    const rawRole = p?.['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'] ?? p?.['role'];
    const role = Array.isArray(rawRole) ? String(rawRole[0] ?? '') : typeof rawRole === 'string' ? rawRole : '';
    if (role === 'TenantAdmin') return 'Tenant Admin';
    if (role === 'Librarian') return 'Librarian';
    if (role === 'Member') return 'Member';
    return role || 'Member';
  });

  readonly permissions = computed<Set<string>>(() => {
    const payload = this.jwtPayload();
    if (!payload) return new Set<string>();
    const raw = payload['permission'];
    if (Array.isArray(raw)) return new Set(raw.map(String));
    if (typeof raw === 'string') return new Set([raw]);
    return new Set<string>();
  });

  hasPermission(permission: string): boolean {
    return this.permissions().has(permission);
  }

  constructor(private http: HttpClient) {
    if (this.accessToken()) {
      queueMicrotask(() => {
        if (!this.accessToken()) return;
        this.loadMe().subscribe({
          error: (err) => {
            if (err?.status === 401) {
              this.clearTokens();
            }
          }
        });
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
    const refreshToken = sessionStorage.getItem(this.REFRESH_KEY) ?? '';
    return this.http.post<AuthTokensResponse>('/api/auth/refresh', { refreshToken }).pipe(
      tap((res) => this.saveTokens(res))
    );
  }

  logout(): Observable<unknown> {
    const refreshToken = sessionStorage.getItem(this.REFRESH_KEY) ?? '';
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

  changePassword(payload: { currentPassword: string; newPassword: string }): Observable<{ message: string }> {
    return this.http.post<{ message: string }>('/api/auth/change-password', payload);
  }

  loadMe(): Observable<AuthUserMe> {
    return this.http.get<AuthUserMe>('/api/auth/me').pipe(
      tap((me) => this.currentUser.set(me))
    );
  }

  getRefreshToken(): string | null {
    return sessionStorage.getItem(this.REFRESH_KEY);
  }

  clearTokens(): void {
    sessionStorage.removeItem(this.ACCESS_KEY);
    sessionStorage.removeItem(this.REFRESH_KEY);
    this.accessToken.set(null);
    this.currentUser.set(null);
    if (typeof window !== 'undefined' && !window.location.pathname.endsWith('/login')) {
      window.location.assign('/login');
    }
  }

  private saveTokens(res: AuthTokensResponse): void {
    sessionStorage.setItem(this.ACCESS_KEY, res.accessToken);
    sessionStorage.setItem(this.REFRESH_KEY, res.refreshToken);
    this.accessToken.set(res.accessToken);
    this.loadMe().subscribe({ error: () => {} });
  }
}
