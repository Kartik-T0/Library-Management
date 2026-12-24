import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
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
      <div class="shell" [class.sidebar-collapsed]="!sidebarOpen()">
        <div
          class="sidebar-backdrop"
          *ngIf="sidebarOpen()"
          (click)="sidebarOpen.set(false)"
          aria-hidden="true">
        </div>
        <app-sidebar [tenantSlug]="tenantSlug" [open]="sidebarOpen()" />
        <div class="main-area">
          <app-topbar
            [pageTitle]="pageTitle"
            [sidebarOpen]="sidebarOpen()"
            (toggleSidebar)="sidebarOpen.set(!sidebarOpen())" />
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
      transition: margin-left 0.28s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .shell.sidebar-collapsed .main-area {
      margin-left: 0;
    }
    .content {
      flex: 1;
      min-width: 0;
    }
    .sidebar-backdrop {
      display: none;
    }
    @media (max-width: 768px) {
      .main-area {
        margin-left: 0 !important;
      }
      .sidebar-backdrop {
        display: block;
        position: fixed;
        inset: 0;
        background: rgba(8, 14, 11, 0.58);
        backdrop-filter: blur(2px);
        z-index: 40;
      }
    }
  `]
})
export class TenantShellComponent implements OnInit {
  tenantSlug = 'central';
  pageTitle = 'Dashboard';
  readonly sidebarOpen = signal(typeof window !== 'undefined' ? window.innerWidth > 768 : true);

  constructor(
    private router: Router,
    private authService: AuthService,
    public tenantService: TenantService
  ) {}

  ngOnInit(): void {
    const jwtSlug = this.authService.jwtTenantSubdomain();
    if (jwtSlug) {
      this.tenantSlug = jwtSlug;
      this.tenantService.setTenantSlug(jwtSlug);
    } else {
      this.tenantService.loadCurrentTenant();
    }

    this.updateTitle(this.router.url);
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        this.updateTitle(e.urlAfterRedirects);
        if (typeof window !== 'undefined' && window.innerWidth <= 768) {
          this.sidebarOpen.set(false);
        }
      });
  }

  private updateTitle(url: string): void {
    const seg = url.split('?')[0].split('/').filter(Boolean)[0] ?? 'overview';
    const map: Record<string, string> = {
      overview: 'Dashboard',
      catalog: 'Book catalogue',
      members: this.authService.hasPermission('members.manage') ? 'Members' : 'My profile',
      circulation: 'Borrowing',
      holds: 'Holds',
      fines: 'Fines',
      reports: 'Reports',
      audit: 'Audit log',
      settings: 'Borrowing policy',
      help: 'Help center'
    };
    this.pageTitle = map[seg] ?? 'Dashboard';
  }
}
