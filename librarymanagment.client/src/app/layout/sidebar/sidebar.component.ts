import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { TenantService } from '../../core/services/tenant.service';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-icon">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#122B22" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>
          </svg>
        </div>
        <div class="brand-text">
          <span class="brand-name">folio.</span>
          <span class="brand-sub">LIBRARY STUDIO</span>
        </div>
      </div>

      <div class="nav-section">
        <div class="nav-label">WORKSPACE</div>
        <a [routerLink]="['/', tenantSlug, 'overview']" routerLinkActive="active" class="nav-item">
          <span class="nav-icon">⊞</span>
          <span>Overview</span>
          <span class="active-dot"></span>
        </a>
        <a *ngIf="authService.hasPermission('books.view')" [routerLink]="['/', tenantSlug, 'catalog']" routerLinkActive="active" class="nav-item">
          <span class="nav-icon">📖</span>
          <span>Book catalog</span>
          <span class="active-dot"></span>
        </a>
        <a *ngIf="authService.hasPermission('members.view')" [routerLink]="['/', tenantSlug, 'members']" routerLinkActive="active" class="nav-item">
          <span class="nav-icon">👥</span>
          <span>{{ authService.hasPermission('members.manage') ? 'Members' : 'My profile' }}</span>
          <span class="active-dot"></span>
        </a>
        <a *ngIf="authService.hasPermission('loans.issue')" [routerLink]="['/', tenantSlug, 'circulation']" routerLinkActive="active" class="nav-item">
          <span class="nav-icon">⇄</span>
          <span>Borrowing</span>
          <span class="active-dot"></span>
        </a>
        <a *ngIf="authService.hasPermission('holds.place')" [routerLink]="['/', tenantSlug, 'holds']" routerLinkActive="active" class="nav-item">
          <span class="nav-icon">⏳</span>
          <span>Holds</span>
          <span class="active-dot"></span>
        </a>
      </div>

      <div class="nav-section" *ngIf="authService.hasPermission('tenant.manage') || !authService.isAuthenticated()">
        <div class="nav-label">{{ authService.isAuthenticated() ? 'ADMIN' : 'ACCOUNT' }}</div>
        <a *ngIf="authService.hasPermission('tenant.manage')" [routerLink]="['/', tenantSlug, 'settings']" routerLinkActive="active" class="nav-item">
          <span class="nav-icon">⚙</span>
          <span>Borrowing policy</span>
          <span class="active-dot"></span>
        </a>
        <a *ngIf="!authService.isAuthenticated()" [routerLink]="['/', tenantSlug, 'login']" routerLinkActive="active" class="nav-item">
          <span class="nav-icon">🔑</span>
          <span>Sign in</span>
          <span class="active-dot"></span>
        </a>
      </div>

      <div class="workspace-card">
        <div class="workspace-avatar">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#D9F2B4" stroke-width="2">
            <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>
          </svg>
        </div>
        <div class="workspace-meta">
          <div class="workspace-name">{{ tenantService.tenant()?.name || 'Central City Library' }}</div>
          <div class="workspace-sub">Demo workspace</div>
        </div>
      </div>
    </aside>
  `,
  styles: [`
    .sidebar {
      width: 224px;
      min-height: 100vh;
      background: #122B22;
      color: #E2ECE7;
      display: flex;
      flex-direction: column;
      padding: 20px 14px;
      box-sizing: border-box;
      flex-shrink: 0;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 4px 6px 24px;
    }
    .brand-icon {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      background: #D9F2B4;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    .brand:hover .brand-icon {
      transform: rotate(-6deg) scale(1.06);
    }
    .brand-text {
      display: flex;
      flex-direction: column;
      line-height: 1.1;
    }
    .brand-name {
      font-size: 18px;
      font-weight: 700;
      color: #FFFFFF;
      letter-spacing: -0.02em;
    }
    .brand-sub {
      font-size: 9px;
      letter-spacing: 0.14em;
      color: #8BA89C;
      margin-top: 2px;
    }
    .nav-section {
      margin-bottom: 22px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .nav-label {
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 0.1em;
      color: #6E8F82;
      padding: 0 10px 6px;
    }
    .nav-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 9px 12px;
      border-radius: 10px;
      color: #C7D8D0;
      text-decoration: none;
      font-size: 13.5px;
      font-weight: 500;
      transition: background 0.2s ease, color 0.2s ease, transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .nav-item:hover {
      background: rgba(255, 255, 255, 0.06);
      color: #FFFFFF;
      transform: translateX(2px);
    }
    .nav-item.active {
      background: #D9F2B4;
      color: #122B22;
      font-weight: 600;
      transform: translateX(0);
    }
    .nav-icon {
      width: 18px;
      text-align: center;
      font-size: 14px;
    }
    .active-dot {
      margin-left: auto;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: currentColor;
      transform: scale(0);
      transition: transform 0.24s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    .nav-item.active .active-dot {
      transform: scale(1);
    }
    .workspace-card {
      margin-top: auto;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.08);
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
      background: rgba(217, 242, 180, 0.14);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .workspace-meta { overflow: hidden; }
    .workspace-name {
      font-size: 12.5px;
      font-weight: 600;
      color: #FFFFFF;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .workspace-sub { font-size: 11px; color: #8BA89C; }
  `]
})
export class SidebarComponent {
  @Input() tenantSlug = 'central';
  constructor(
    public tenantService: TenantService,
    public authService: AuthService
  ) {}
}
