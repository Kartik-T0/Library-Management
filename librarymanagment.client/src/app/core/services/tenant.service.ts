import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { catchError, of, tap } from 'rxjs';

export interface TenantInfo {
  id: string;
  name: string;
  subdomain: string;
  logoUrl: string;
  themeColor: string;
}

export interface PublicTenantOption {
  id: string;
  name: string;
  subdomain: string;
}

@Injectable({ providedIn: 'root' })
export class TenantService {
  readonly currentTenantSlug = signal<string>('central');
  readonly tenant = signal<TenantInfo | null>(null);
  readonly availableTenants = signal<PublicTenantOption[]>([]);
  readonly notFound = signal<boolean>(false);

  constructor(private http: HttpClient) {}

  setTenantSlug(slug: string, fetchDetails = true): void {
    const normalized = slug.trim().toLowerCase();
    if (!normalized) return;
    this.currentTenantSlug.set(normalized);
    if (fetchDetails) {
      this.loadCurrentTenant();
    }
  }

  loadPublicTenants(): void {
    this.http.get<PublicTenantOption[]>('/api/tenant/list').subscribe({
      next: (list) => this.availableTenants.set(list),
      error: () => {}
    });
  }

  loadCurrentTenant(): void {
    this.notFound.set(false);
    this.http
      .get<TenantInfo>('/api/tenant/current')
      .pipe(
        tap((info) => {
          this.tenant.set(info);
          if (info.subdomain) {
            this.currentTenantSlug.set(info.subdomain.toLowerCase());
          }
          if (info.themeColor) {
            document.documentElement.style.setProperty('--tenant-accent', info.themeColor);
          }
        }),
        catchError((err) => {
          if (err?.status === 404) {
            this.notFound.set(true);
            this.tenant.set(null);
          }
          return of(null);
        })
      )
      .subscribe();
  }
}
