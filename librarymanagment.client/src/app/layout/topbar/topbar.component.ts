import { Component, ElementRef, HostListener, Input, ViewChild, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { TenantService } from '../../core/services/tenant.service';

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
        <div class="search-box" [class.expanded]="searchFocused()">
          <span class="search-icon">🔍</span>
          <input
            #searchInput
            type="text"
            placeholder="Search anything..."
            aria-label="Search anything"
            (focus)="searchFocused.set(true)"
            (blur)="searchFocused.set(false)" />
          <kbd>{{ searchFocused() ? 'ESC' : '⌘K' }}</kbd>
        </div>

        <div class="menu-anchor">
          <button
            class="icon-btn"
            type="button"
            aria-label="Notifications"
            (click)="toggleMenu('notif')">
            <span>🔔</span>
            <span class="notif-dot"></span>
          </button>

          <div class="origin-menu" [class.open]="openMenu() === 'notif'">
            <div class="menu-title">Notifications</div>
            <div class="menu-item">2 books are overdue today</div>
            <div class="menu-item">New checkout by Olivia Rhye</div>
          </div>
        </div>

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
      height: 64px;
      background: #FAF9F6;
      border-bottom: 1px solid #ECEAE4;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 28px;
      box-sizing: border-box;
      position: relative;
      z-index: 20;
    }
    .breadcrumb {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13.5px;
    }
    .crumb-muted { color: #78766E; }
    .crumb-sep { color: #B5B2A8; }
    .crumb-active { color: #1C1B18; font-weight: 600; }
    .topbar-actions {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .search-box {
      display: flex;
      align-items: center;
      gap: 8px;
      background: #FFFFFF;
      border: 1px solid #E6E3DC;
      border-radius: 10px;
      padding: 6px 10px;
      width: 220px;
      transition: width 0.34s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s, box-shadow 0.2s;
    }
    .search-box.expanded {
      width: 330px;
      border-color: #122B22;
      box-shadow: 0 6px 18px rgba(18, 43, 34, 0.08);
    }
    .search-box input {
      border: none;
      outline: none;
      background: transparent;
      font-size: 13px;
      color: #1C1B18;
      width: 100%;
    }
    .search-box kbd {
      font-size: 10.5px;
      color: #78766E;
      background: #F3F1EC;
      padding: 2px 6px;
      border-radius: 5px;
      font-family: inherit;
    }
    .menu-anchor {
      position: relative;
    }
    .icon-btn {
      position: relative;
      width: 36px;
      height: 36px;
      border-radius: 10px;
      border: 1px solid #E6E3DC;
      background: #FFFFFF;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: transform 0.16s ease, border-color 0.2s;
    }
    .icon-btn:active { transform: scale(0.94); }
    .notif-dot {
      position: absolute;
      top: 7px;
      right: 8px;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #DC2626;
      border: 1.5px solid #FFFFFF;
    }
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
    .profile-trigger:hover { background: #F1EFE9; }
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
      color: #1C1B18;
      line-height: 1.2;
    }
    .profile-role {
      font-size: 11.5px;
      color: #78766E;
    }
    .chevron {
      color: #78766E;
      font-size: 14px;
      transition: transform 0.22s ease;
    }
    .chevron.rotated { transform: rotate(180deg); }
    .origin-menu {
      position: absolute;
      top: calc(100% + 8px);
      right: 0;
      min-width: 220px;
      background: #FFFFFF;
      border: 1px solid #E6E3DC;
      border-radius: 12px;
      padding: 8px;
      box-shadow: 0 14px 30px rgba(18, 43, 34, 0.12);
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
      color: #78766E;
      padding: 6px 10px;
    }
    .menu-item {
      font-size: 13px;
      color: #1C1B18;
      padding: 8px 10px;
      border-radius: 8px;
      cursor: pointer;
    }
    .menu-item:hover {
      background: #F4F2ED;
    }
    .menu-link {
      display: block;
      text-decoration: none;
    }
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
  @ViewChild('searchInput') searchInput?: ElementRef<HTMLInputElement>;

  readonly searchFocused = signal(false);
  readonly openMenu = signal<'notif' | 'profile' | null>(null);

  constructor(
    public authService: AuthService,
    public tenantService: TenantService,
    private router: Router
  ) {}

  userInitials(): string {
    const email = this.authService.currentUser()?.email;
    return email ? email.slice(0, 2).toUpperCase() : 'GU';
  }

  signOut(): void {
    this.openMenu.set(null);
    this.authService.logout().subscribe({
      next: () => this.router.navigate(['/', this.tenantService.currentTenantSlug(), 'login']),
      error: () => this.authService.clearTokens()
    });
  }

  toggleMenu(menu: 'notif' | 'profile'): void {
    this.openMenu.set(this.openMenu() === menu ? null : menu);
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(e: KeyboardEvent): void {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      this.searchInput?.nativeElement.focus();
    } else if (e.key === 'Escape') {
      this.searchInput?.nativeElement.blur();
      this.openMenu.set(null);
    }
  }
}
