import { Injectable } from '@angular/core';
import { HttpErrorResponse, HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Observable, catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  private isRefreshing = false;

  constructor(private authService: AuthService) {}

  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    const token = this.authService.accessToken();
    const authReq = token && !req.url.includes('/api/auth/refresh')
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : req;

    return next.handle(authReq).pipe(
      catchError((err: HttpErrorResponse) => {
        if (err.status === 401 && !this.isRefreshing && !req.url.includes('/api/auth/')) {
          const refreshToken = this.authService.getRefreshToken();
          if (refreshToken) {
            this.isRefreshing = true;
            return this.authService.refresh().pipe(
              switchMap((tokens) => {
                this.isRefreshing = false;
                const retry = req.clone({
                  setHeaders: { Authorization: `Bearer ${tokens.accessToken}` }
                });
                return next.handle(retry);
              }),
              catchError((refreshErr) => {
                this.isRefreshing = false;
                this.authService.clearTokens();
                return throwError(() => refreshErr);
              })
            );
          }
        }
        return throwError(() => err);
      })
    );
  }
}
