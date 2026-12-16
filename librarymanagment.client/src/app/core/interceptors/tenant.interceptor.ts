import { Injectable } from '@angular/core';
import { HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Observable } from 'rxjs';
import { TenantService } from '../services/tenant.service';

@Injectable()
export class TenantInterceptor implements HttpInterceptor {
  constructor(private tenantService: TenantService) {}

  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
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
