import { Component, HostListener, Input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { TenantService } from '../../core/services/tenant.service';
import { ThemeService } from '../../core/services/theme.service';

@Component({
  selector: 'app-topbar',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <header class="topbar">
      <div class="breadcrumb">
        <span class="crumb-muted">Workspace</span>
        <span class="crumb-sep">›</span>
        <span class="crumb-active">{{ pageTitle }}</span>
      </div>

      <div class="topbar-actions">
        <button
          type="button"
          class="theme-btn"
          [attr.aria-label]="themeService.isDark() ? 'Switch to light mode' : 'Switch to dark mode'"
          (click)="themeService.toggle()">
          <span>{{ themeService.isDark() ? '☀ Light' : '☾ Dark' }}</span>
        </button>

        <div class="menu-anchor">
          <button type="button" class="profile-trigger" (click)="toggleMenu('profile')">
            <div class="avatar">{{ userInitials() }}</div>
            <div class="profile-info">
              <div class="profile-name">{{ authService.currentUser()?.email || 'Guest' }}</div>
              <div class="profile-role">{{ authService.isAuthenticated() ? 'Signed in' : 'Not signed in' }}</div>
            </div>
            <span class="chevron" [class.rotated]="openMenu() === 'profile'">⌄</span>
          </button>

          <div class="origin-menu" [class.open]="openMenu() === 'profile'">
            <div class="menu-title">{{ authService.currentUser()?.email || 'Account' }}</div>
            <a
              *ngIf="!authService.isAuthenticated()"
              [routerLink]="['/', tenantService.currentTenantSlug(), 'login']"
              (click)="openMenu.set(null)"
              class="menu-item menu-link">
              Sign in / Register
            </a>
            <button
              *ngIf="authService.isAuthenticated()"
              type="button"
              class="menu-item menu-btn"
              (click)="signOut()">
              Sign out
            </button>
          </div>
        </div>
      </div>
    </header>
  `,
  styles: [`
    .topbar {
      position: fixed;
      top: 0;
      left: 224px;
      right: 0;
      height: 64px;
      background: var(--bg-surface, #FAF9F6);
      border-bottom: 1px solid var(--border-color, #ECEAE4);
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 28px;
      box-sizing: border-box;
      z-index: 25;
    }
    .breadcrumb {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13.5px;
    }
    .crumb-muted { color: var(--text-muted, #78766E); }
    .crumb-sep { color: #B5B2A8; }
    .crumb-active { color: var(--text-primary, #1C1B18); font-weight: 600; }
    .topbar-actions {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .theme-btn {
      border: 1px solid var(--border-color, #E6E3DC);
      background: var(--bg-card, #FFFFFF);
      color: var(--text-primary, #1C1B18);
      border-radius: 999px;
      padding: 6px 13px;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      transition: transform 0.16s ease, background 0.2s ease;
    }
    .theme-btn:active { transform: scale(0.95); }
    .menu-anchor { position: relative; }
    .profile-trigger {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 4px 8px;
      border: none;
      background: transparent;
      border-radius: 10px;
      cursor: pointer;
      text-align: left;
      transition: background 0.18s;
    }
    .profile-trigger:hover { background: var(--bg-hover, #F1EFE9); }
    .avatar {
      width: 34px;
      height: 34px;
      border-radius: 50%;
      background: #E2F0D9;
      color: #122B22;
      font-size: 12px;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .profile-name {
      font-size: 13px;
      font-weight: 600;
      color: var(--text-primary, #1C1B18);
      line-height: 1.2;
    }
    .profile-role {
      font-size: 11.5px;
      color: var(--text-muted, #78766E);
    }
    .chevron {
      color: var(--text-muted, #78766E);
      font-size: 14px;
      transition: transform 0.22s ease;
    }
    .chevron.rotated { transform: rotate(180deg); }
    .origin-menu {
      position: absolute;
      top: calc(100% + 8px);
      right: 0;
      min-width: 220px;
      background: var(--bg-card, #FFFFFF);
      border: 1px solid var(--border-color, #E6E3DC);
      border-radius: 12px;
      padding: 8px;
      box-shadow: 0 14px 30px rgba(18, 43, 34, 0.14);
      transform-origin: top right;
      transform: scale(0.9) translateY(-6px);
      opacity: 0;
      pointer-events: none;
      transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.18s ease;
    }
    .origin-menu.open {
      transform: scale(1) translateY(0);
      opacity: 1;
      pointer-events: auto;
    }
    .menu-title {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--text-muted, #78766E);
      padding: 6px 10px;
    }
    .menu-item {
      font-size: 13px;
      color: var(--text-primary, #1C1B18);
      padding: 8px 10px;
      border-radius: 8px;
      cursor: pointer;
    }
    .menu-item:hover { background: var(--bg-hover, #F4F2ED); }
    .menu-link { display: block; text-decoration: none; }
    .menu-btn {
      width: 100%;
      text-align: left;
      border: none;
      background: transparent;
      font-family: inherit;
    }
  `]
})
export class TopbarComponent {
  @Input() pageTitle = 'Overview';
  readonly openMenu = signal<'profile' | null>(null);

  constructor(
    public authService: AuthService,
    public tenantService: TenantService,
    public themeService: ThemeService,
    private router: Router
  ) {}

  toggleMenu(menu: 'profile'): void {
    this.openMenu.set(this.openMenu() === menu ? null : menu);
  }

  userInitials(): string {
    const email = this.authService.currentUser()?.email;
    return email ? email.slice(0, 2).toUpperCase() : 'GU';
  }

  signOut(): void {
    this.openMenu.set(null);
    this.authService.logout().subscribe({
      next: () => this.router.navigate(['/', this.tenantService.currentTenantSlug(), 'login']),
      error: () => {
        this.authService.clearTokens();
        this.router.navigate(['/', this.tenantService.currentTenantSlug(), 'login']);
      }
    });
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      this.openMenu.set(null);
    }
  }
}
