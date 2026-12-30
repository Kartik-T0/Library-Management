import { Injectable } from '@angular/core';
import { HttpErrorResponse, HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { EMPTY, Observable, catchError, finalize, shareReplay, switchMap, throwError, timeout } from 'rxjs';
import { AuthService, AuthTokensResponse } from '../services/auth.service';

@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  private refreshInProgress: Observable<AuthTokensResponse> | null = null;
  private readonly inFlightMutations = new Set<string>();

  constructor(private authService: AuthService) {}

  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    const mutationKey = this.getMutationKey(req);
    if (mutationKey && this.inFlightMutations.has(mutationKey)) {
      return EMPTY;
    }
    if (mutationKey) {
      this.inFlightMutations.add(mutationKey);
    }

    const token = this.authService.accessToken();
    const authReq = token && !req.url.includes('/api/auth/refresh')
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : req;

    return next.handle(authReq).pipe(
      timeout(30000),
      catchError((err: HttpErrorResponse) => {
        if (err.status !== 401 || !this.shouldRefresh(req)) {
          return throwError(() => err);
        }

        if (!this.authService.getRefreshToken()) {
          this.authService.clearTokens();
          return throwError(() => err);
        }

        return this.refreshAccessToken().pipe(
          switchMap((tokens) => {
            const retry = req.clone({
              setHeaders: { Authorization: `Bearer ${tokens.accessToken}` }
            });
            return next.handle(retry).pipe(timeout(30000));
          })
        );
      }),
      finalize(() => {
        if (mutationKey) {
          this.inFlightMutations.delete(mutationKey);
        }
      })
    );
  }

  private getMutationKey(req: HttpRequest<unknown>): string | null {
    const method = req.method.toUpperCase();
    if (method !== 'POST' && method !== 'PUT' && method !== 'PATCH' && method !== 'DELETE') {
      return null;
    }
    let bodyKey = '';
    if (req.body instanceof FormData) {
      bodyKey = 'FormData';
    } else if (req.body !== null && req.body !== undefined) {
      try {
        bodyKey = JSON.stringify(req.body);
      } catch {
        bodyKey = String(req.body);
      }
    }
    return `${method}:${req.urlWithParams}:${bodyKey}`;
  }

  private refreshAccessToken(): Observable<AuthTokensResponse> {
    if (!this.refreshInProgress) {
      this.refreshInProgress = this.authService.refresh().pipe(
        catchError((refreshErr) => {
          this.authService.clearTokens();
          return throwError(() => refreshErr);
        }),
        finalize(() => {
          this.refreshInProgress = null;
        }),
        shareReplay({ bufferSize: 1, refCount: false })
      );
    }

    return this.refreshInProgress;
  }

  private shouldRefresh(req: HttpRequest<unknown>): boolean {
    return !req.url.includes('/api/auth/') || req.url.endsWith('/api/auth/me');
  }
}
