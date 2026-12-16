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
          class="theme-switch"
          role="switch"
          [attr.aria-checked]="themeService.isDark()"
          [attr.aria-label]="themeService.isDark() ? 'Switch to light mode' : 'Switch to dark mode'"
          [class.dark]="themeService.isDark()"
          (click)="themeService.toggle()">
          <span class="theme-track">
            <span class="theme-thumb">
              <svg *ngIf="!themeService.isDark()" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>
              </svg>
              <svg *ngIf="themeService.isDark()" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>
              </svg>
            </span>
          </span>
        </button>

        <div class="menu-anchor">
          <button type="button" class="profile-trigger" (click)="toggleMenu('profile')">
            <div class="avatar">{{ userInitials() }}</div>
            <div class="profile-info">
              <div class="profile-name">{{ displayName() }}</div>
              <div class="profile-role">{{ authService.roleLabel() }}</div>
            </div>
            <span class="chevron" [class.rotated]="openMenu() === 'profile'">⌄</span>
          </button>

          <div class="origin-menu" [class.open]="openMenu() === 'profile'">
            <div class="menu-title">{{ displayName() }}</div>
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
    .theme-switch {
      border: none;
      background: transparent;
      padding: 0;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
    }
    .theme-track {
      position: relative;
      width: 52px;
      height: 28px;
      border-radius: 999px;
      background: #E8E5DD;
      border: 1px solid var(--border-color, #DCD8CE);
      transition: background 0.3s ease, border-color 0.3s ease;
      display: flex;
      align-items: center;
      padding: 2px;
      box-sizing: border-box;
    }
    .theme-switch.dark .theme-track {
      background: #1C2E26;
      border-color: #2E4B3E;
    }
    .theme-thumb {
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: #FFFFFF;
      color: #D97706;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.16);
      transform: translateX(0);
      transition: transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1), background 0.3s ease, color 0.3s ease;
    }
    .theme-switch.dark .theme-thumb {
      transform: translateX(24px);
      background: #0F1A15;
      color: #D9F2B4;
    }
    .theme-switch:active .theme-thumb {
      width: 26px;
    }
    .theme-switch.dark:active .theme-thumb {
      transform: translateX(20px);
    }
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

  displayName(): string {
    return (
      this.authService.currentUser()?.email ||
      this.authService.jwtEmail() ||
      (this.authService.isAuthenticated() ? this.authService.roleLabel() : 'Guest')
    );
  }

  userInitials(): string {
    const name = this.authService.currentUser()?.email || this.authService.jwtEmail();
    if (name) return name.slice(0, 2).toUpperCase();
    return this.authService.isAuthenticated() ? 'ME' : 'GU';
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
