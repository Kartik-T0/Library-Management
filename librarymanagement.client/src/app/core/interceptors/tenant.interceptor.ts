import { Injectable } from '@angular/core';
import { HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Observable } from 'rxjs';
import { TenantService } from '../services/tenant.service';

@Injectable()
export class TenantInterceptor implements HttpInterceptor {
  constructor(private tenantService: TenantService) {}

  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    if (
      req.url.includes('/api/auth/login') ||
      req.url.includes('/api/auth/refresh') ||
      req.url.includes('/api/auth/logout') ||
      req.url.includes('/api/auth/forgot-password') ||
      req.url.includes('/api/auth/reset-password') ||
      req.url.includes('/api/tenant/list')
    ) {
      return next.handle(req);
    }

    const slug = this.tenantService.currentTenantSlug();
    if (!slug) {
      return next.handle(req);
    }

    const cloned = req.clone({
      setHeaders: {
        'X-Tenant': slug
      }
    });
    return next.handle(cloned);
  }
}
