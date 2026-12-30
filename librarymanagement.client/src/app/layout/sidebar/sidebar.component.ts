import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { TenantService } from '../../core/services/tenant.service';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <aside class="sidebar" [class.closed]="!open">
      <div class="brand">
        <div class="brand-icon">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#122B22" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>
          </svg>
        </div>
        <div class="brand-text">
          <span class="brand-name">Ashlib</span>
          <span class="brand-sub">LIBRARY STUDIO</span>
        </div>
      </div>

      <div class="nav-section">
        <div class="nav-label">{{ themeService.t('WORKSPACE', 'कार्यक्षेत्र') }}</div>
        <a routerLink="/overview" routerLinkActive="active" class="nav-item">
          <svg class="nav-svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/>
            <rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>
          </svg>
          <span>{{ themeService.t('Dashboard', 'डैशबोर्ड') }}</span>
          <span class="active-dot"></span>
        </a>
        <a *ngIf="authService.hasPermission('books.view')" routerLink="/catalog" routerLinkActive="active" class="nav-item">
          <svg class="nav-svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
          </svg>
          <span>{{ themeService.t('Book catalogue', 'पुस्तक सूची') }}</span>
          <span class="active-dot"></span>
        </a>
        <a *ngIf="authService.hasPermission('members.view')" routerLink="/members" routerLinkActive="active" class="nav-item">
          <svg class="nav-svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
            <path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
          </svg>
          <span>{{ authService.hasPermission('members.manage') ? themeService.t('Members', 'सदस्य') : themeService.t('My profile', 'मेरी प्रोफ़ाइल') }}</span>
          <span class="active-dot"></span>
        </a>
        <a *ngIf="authService.hasPermission('loans.issue')" routerLink="/circulation" routerLinkActive="active" class="nav-item">
          <svg class="nav-svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>
          </svg>
          <span>{{ themeService.t('Borrowing', 'उधार व वापसी') }}</span>
          <span class="active-dot"></span>
        </a>
        <a *ngIf="authService.hasPermission('holds.place')" routerLink="/holds" routerLinkActive="active" class="nav-item">
          <svg class="nav-svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
          </svg>
          <span>{{ themeService.t('Holds', 'आरक्षण') }}</span>
          <span class="active-dot"></span>
        </a>
        <a *ngIf="authService.hasPermission('fines.view')" routerLink="/fines" routerLinkActive="active" class="nav-item">
          <svg class="nav-svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/>
            <path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>
          </svg>
          <span>{{ themeService.t('Fines', 'जुर्माना') }}</span>
          <span class="active-dot"></span>
        </a>
        <a *ngIf="authService.hasPermission('reports.view')" routerLink="/reports" routerLinkActive="active" class="nav-item">
          <svg class="nav-svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>
          </svg>
          <span>{{ themeService.t('Reports', 'रिपोर्ट') }}</span>
          <span class="active-dot"></span>
        </a>
      </div>

      <div class="nav-section" *ngIf="authService.hasPermission('tenant.manage') || authService.hasPermission('audit.view') || !authService.isAuthenticated()">
        <div class="nav-label">{{ authService.isAuthenticated() ? themeService.t('ADMIN', 'व्यवस्थापक') : themeService.t('ACCOUNT', 'खाता') }}</div>
        <a *ngIf="authService.hasPermission('audit.view')" routerLink="/audit" routerLinkActive="active" class="nav-item">
          <svg class="nav-svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/>
          </svg>
          <span>{{ themeService.t('Audit log', 'ऑडिट लॉग') }}</span>
          <span class="active-dot"></span>
        </a>
        <a *ngIf="authService.hasPermission('tenant.manage')" routerLink="/settings" routerLinkActive="active" class="nav-item">
          <svg class="nav-svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/>
            <circle cx="12" cy="12" r="3"/>
          </svg>
          <span>{{ themeService.t('Borrowing policy', 'उधार नीति') }}</span>
          <span class="active-dot"></span>
        </a>
        <a *ngIf="!authService.isAuthenticated()" routerLink="/login" routerLinkActive="active" class="nav-item">
          <svg class="nav-svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" x2="3" y1="12" y2="12"/>
          </svg>
          <span>{{ themeService.t('Sign in', 'साइन इन') }}</span>
          <span class="active-dot"></span>
        </a>
      </div>

      <div class="workspace-card">
        <div class="workspace-avatar">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>
          </svg>
        </div>
        <div class="workspace-meta">
          <div class="workspace-name">{{ tenantService.tenant()?.name || 'Central City Library' }}</div>
          <div class="workspace-sub">{{ themeService.t('Active workspace', 'सक्रिय कार्यक्षेत्र') }}</div>
        </div>
      </div>
    </aside>
  `,
  styles: [`
    .sidebar {
      position: fixed;
      top: 0;
      left: 0;
      bottom: 0;
      width: 224px;
      height: 100vh;
      overflow-y: auto;
      background: var(--sidebar-bg, linear-gradient(180deg, #F3F0E6 0%, #EAE5D7 100%));
      border-right: 1px solid var(--sidebar-border, #DFD9C9);
      color: var(--sidebar-text, #1B2A22);
      display: flex;
      flex-direction: column;
      padding: 20px 14px;
      box-sizing: border-box;
      z-index: 30;
      transform: translateX(0);
      transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), background 0.35s ease, border-color 0.35s ease;
    }
    .sidebar.closed {
      transform: translateX(-100%);
    }
    @media (max-width: 1024px) {
      .sidebar {
        z-index: 45;
        width: min(260px, 82vw);
        box-shadow: 12px 0 36px rgba(0, 0, 0, 0.45);
      }
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 0 6px 22px 44px;
    }
    .brand-icon {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      background: linear-gradient(135deg, #E5C484 0%, #C59B57 100%);
      box-shadow: 0 2px 10px rgba(217, 179, 118, 0.22);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .brand-text { display: flex; flex-direction: column; line-height: 1.1; }
    .brand-name { font-size: 18px; font-weight: 700; color: var(--sidebar-brand, #13291F); letter-spacing: -0.02em; }
    .brand-sub { font-size: 9px; letter-spacing: 0.14em; color: var(--sidebar-muted, #69776E); margin-top: 2px; }
    .nav-section { margin-bottom: 22px; display: flex; flex-direction: column; gap: 4px; }
    .nav-label { font-size: 10px; font-weight: 600; letter-spacing: 0.1em; color: var(--sidebar-muted, #767368); padding: 0 10px 6px; }
    .nav-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 9px 12px;
      border-radius: 10px;
      border: 1px solid transparent;
      color: var(--sidebar-link, #2D3B34);
      text-decoration: none;
      font-size: 13.5px;
      font-weight: 500;
      transition: background 0.18s ease, color 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
    }
    .nav-item:hover { background: var(--sidebar-hover-bg, rgba(46, 111, 82, 0.08)); color: var(--sidebar-brand, #122B22); }
    .nav-item.active {
      background: var(--sidebar-active-bg, linear-gradient(135deg, rgba(46, 111, 82, 0.13) 0%, rgba(197, 155, 87, 0.15) 100%));
      color: var(--sidebar-active-text, #132B21);
      border-color: var(--sidebar-active-border, rgba(197, 155, 87, 0.42));
      box-shadow: 0 2px 10px rgba(197, 155, 87, 0.12);
      font-weight: 600;
    }
    .nav-svg { flex-shrink: 0; }
    .active-dot {
      margin-left: auto;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: currentColor;
      transform: scale(0);
      transition: transform 0.24s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    .nav-item.active .active-dot { transform: scale(1); }
    .workspace-card {
      margin-top: auto;
      background: var(--sidebar-card-bg, rgba(255, 255, 255, 0.72));
      border: 1px solid var(--sidebar-card-border, rgba(197, 155, 87, 0.3));
      border-radius: 12px;
      padding: 10px 12px;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .workspace-avatar {
      width: 32px;
      height: 32px;
      border-radius: 8px;
      background: var(--sidebar-avatar-bg, rgba(46, 111, 82, 0.14));
      color: var(--sidebar-avatar-fg, #1E543D);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .workspace-meta { overflow: hidden; }
    .workspace-name { font-size: 12.5px; font-weight: 600; color: var(--sidebar-brand, #151816); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .workspace-sub { font-size: 11px; color: var(--sidebar-muted, #69776E); }
  `]
})
export class SidebarComponent {
  @Input() tenantSlug = 'central';
  @Input() open = true;
  constructor(
    public tenantService: TenantService,
    public authService: AuthService,
    public themeService: ThemeService
  ) {}
}
