import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { TenantService } from '../../core/services/tenant.service';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { TopbarComponent } from '../topbar/topbar.component';
import { NotFoundComponent } from '../../features/not-found/not-found.component';

@Component({
  selector: 'app-tenant-shell',
  standalone: true,
  imports: [CommonModule, RouterModule, SidebarComponent, TopbarComponent, NotFoundComponent],
  template: `
    <app-not-found *ngIf="tenantService.notFound(); else workspace" />
    <ng-template #workspace>
      <div class="shell">
        <app-sidebar [tenantSlug]="tenantSlug" />
        <div class="main-area">
          <app-topbar [pageTitle]="pageTitle" />
          <main class="content">
            <router-outlet />
          </main>
        </div>
      </div>
    </ng-template>
  `,
  styles: [`
    .shell {
      display: flex;
      min-height: 100vh;
      width: 100%;
      margin: 0;
      padding: 0;
      background: var(--bg-page, #F8F7F4);
    }
    .main-area {
      flex: 1;
      margin-left: 224px;
      padding-top: 64px;
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .content {
      flex: 1;
    }
  `]
})
export class TenantShellComponent implements OnInit {
  tenantSlug = 'central';
  pageTitle = 'Dashboard';

  constructor(
    private route: ActivatedRoute,
    public tenantService: TenantService
  ) {}

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const slug = params.get('tenant') ?? 'central';
      this.tenantSlug = slug;
      this.tenantService.setTenantSlug(slug);
    });
  }
}
