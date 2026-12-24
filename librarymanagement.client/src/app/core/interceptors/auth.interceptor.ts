import { Injectable } from '@angular/core';
import { HttpErrorResponse, HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Observable, catchError, finalize, shareReplay, switchMap, throwError } from 'rxjs';
import { AuthService, AuthTokensResponse } from '../services/auth.service';

@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  private refreshInProgress: Observable<AuthTokensResponse> | null = null;

  constructor(private authService: AuthService) {}

  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    const token = this.authService.accessToken();
    const authReq = token && !req.url.includes('/api/auth/refresh')
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : req;

    return next.handle(authReq).pipe(
      catchError((err: HttpErrorResponse) => {
        if (err.status !== 401 || !this.shouldRefresh(req)) {
          return throwError(() => err);
        }

        if (!this.authService.getRefreshToken()) {
          return throwError(() => err);
        }

        return this.refreshAccessToken().pipe(
          switchMap((tokens) => {
            const retry = req.clone({
              setHeaders: { Authorization: `Bearer ${tokens.accessToken}` }
            });
            return next.handle(retry);
          })
        );
      })
    );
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
