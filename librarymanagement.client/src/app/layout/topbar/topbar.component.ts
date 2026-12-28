import { Component, ElementRef, EventEmitter, HostListener, Input, OnInit, Output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { TenantService } from '../../core/services/tenant.service';
import { ThemeService } from '../../core/services/theme.service';

@Component({
  selector: 'app-topbar',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  template: `
    <button type="button" class="menu-toggle-btn" [class.on-sidebar]="sidebarOpen" aria-label="Toggle sidebar" (click)="toggleSidebar.emit()">
      <svg class="menu-svg" [class.rotated]="!sidebarOpen" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>
      </svg>
    </button>
    <header class="topbar" [class.expanded]="!sidebarOpen">
      <div class="topbar-left">
        <div class="breadcrumb">
          <span class="crumb-muted">{{ themeService.t('Workspace', 'कार्यक्षेत्र') }}</span>
          <span class="crumb-sep">›</span>
          <span class="crumb-active">{{ translateTitle(pageTitle) }}</span>
        </div>
      </div>

      <div class="topbar-actions">
        <div class="menu-anchor" *ngIf="authService.isAuthenticated()">
          <button type="button" class="bell-btn" aria-label="Notifications" (click)="toggleMenu('notices')">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>
            </svg>
            <span class="bell-dot" *ngIf="notices().length + announcements().length > 0"></span>
          </button>

          <div class="origin-menu notices-menu" [class.open]="openMenu() === 'notices'" (click)="$event.stopPropagation()">
            <div class="menu-title">Notices &amp; Announcements</div>
            <form *ngIf="authService.hasPermission('announcements.manage')" (ngSubmit)="postAnnouncement()" class="ann-form">
              <input [(ngModel)]="annTitle" name="annTitle" placeholder="Announcement title" required />
              <textarea [(ngModel)]="annBody" name="annBody" rows="2" placeholder="Write announcement for members..." required></textarea>
              <div class="duration-box">
                <div class="duration-head">
                  <span>Reflect for</span>
                  <span class="duration-badge">{{ annDurationDays }} {{ annDurationDays === 1 ? 'day' : 'days' }}</span>
                </div>
                <div class="duration-slider-wrap">
                  <div class="duration-track">
                    <div class="duration-fill" [style.width.%]="((annDurationDays - 1) / 6) * 100"></div>
                  </div>
                  <div
                    class="duration-thumb"
                    [style.left.%]="((annDurationDays - 1) / 6) * 100">
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="7"
                    step="1"
                    [(ngModel)]="annDurationDays"
                    name="annDurationDays"
                    class="duration-range"
                    aria-label="Announcement duration in days" />
                </div>
                <div class="duration-ticks">
                  <span *ngFor="let d of [1,2,3,4,5,6,7]" [class.active]="annDurationDays === d">{{ d }}d</span>
                </div>
              </div>
              <button type="submit" class="ann-btn" [disabled]="postingAnn()">{{ postingAnn() ? 'Posting...' : 'Post announcement' }}</button>
            </form>
            <div class="notice-empty" *ngIf="notices().length === 0 && announcements().length === 0">
              No new notices.
            </div>
            <div class="notice-item" *ngFor="let n of notices()">
              <div class="notice-kind">{{ n.kind }}</div>
              <div class="notice-msg">{{ n.message }}</div>
            </div>
            <div class="notice-item ann" *ngFor="let a of announcements()">
              <div class="ann-head">
                <div class="notice-kind">{{ a.title }} · {{ a.createdByName }}</div>
                <button
                  *ngIf="authService.hasPermission('announcements.manage')"
                  type="button"
                  class="ann-del-btn"
                  [disabled]="deletingAnnId() === a.id"
                  (click)="deleteAnnouncement(a.id)"
                  aria-label="Delete announcement"
                  title="Delete announcement">
                  ✕
                </button>
              </div>
              <div class="notice-msg">{{ a.body }}</div>
            </div>
          </div>
        </div>

        <div class="menu-anchor">
          <button
            type="button"
            class="prefs-trigger"
            [class.open]="openMenu() === 'prefs'"
            [attr.aria-expanded]="openMenu() === 'prefs'"
            aria-label="Display preferences"
            (click)="toggleMenu('prefs')">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <line x1="4" x2="4" y1="21" y2="14"/><line x1="4" x2="4" y1="10" y2="3"/>
              <line x1="12" x2="12" y1="21" y2="12"/><line x1="12" x2="12" y1="8" y2="3"/>
              <line x1="20" x2="20" y1="21" y2="16"/><line x1="20" x2="20" y1="12" y2="3"/>
              <line x1="2" x2="6" y1="14" y2="14"/><line x1="10" x2="14" y1="8" y2="8"/><line x1="18" x2="22" y1="16" y2="16"/>
            </svg>
            <span class="prefs-label">{{ themeService.t('Display', 'दिखावट') }}</span>
            <svg class="prefs-chevron" [class.rotated]="openMenu() === 'prefs'" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="6 9 12 15 18 9"/>
            </svg>
          </button>

          <div class="origin-menu prefs-menu" [class.open]="openMenu() === 'prefs'" (click)="$event.stopPropagation()">
            <div class="menu-title">{{ themeService.t('Theme', 'थीम') }}</div>
            <div class="pref-group">
              <button type="button" class="pref-pill" [class.selected]="!themeService.isDark()" (click)="themeService.setDark(false)">
                ☀ {{ themeService.t('Light', 'लाइट') }}
              </button>
              <button type="button" class="pref-pill" [class.selected]="themeService.isDark()" (click)="themeService.setDark(true)">
                🌙 {{ themeService.t('Dark', 'डार्क') }}
              </button>
            </div>

            <div class="menu-title">{{ themeService.t('Language', 'भाषा') }}</div>
            <div class="pref-group">
              <button type="button" class="pref-pill" [class.selected]="themeService.lang() === 'en'" (click)="themeService.setLang('en')">
                English
              </button>
              <button type="button" class="pref-pill" [class.selected]="themeService.lang() === 'hi'" (click)="themeService.setLang('hi')">
                हिन्दी
              </button>
            </div>

            <div class="menu-title">{{ themeService.t('Font size', 'फ़ॉन्ट आकार') }}</div>
            <div class="pref-group three">
              <button type="button" class="pref-pill" [class.selected]="themeService.fontSize() === 'small'" (click)="themeService.setFontSize('small')">
                {{ themeService.t('Small', 'छोटा') }}
              </button>
              <button type="button" class="pref-pill" [class.selected]="themeService.fontSize() === 'medium'" (click)="themeService.setFontSize('medium')">
                {{ themeService.t('Medium', 'मध्यम') }}
              </button>
              <button type="button" class="pref-pill" [class.selected]="themeService.fontSize() === 'large'" (click)="themeService.setFontSize('large')">
                {{ themeService.t('Large', 'बड़ा') }}
              </button>
            </div>
          </div>
        </div>

        <div class="menu-anchor">
          <button type="button" class="profile-trigger" (click)="toggleMenu('profile')">
            <div class="avatar">{{ userInitials() }}</div>
            <div class="profile-info">
              <div class="profile-name">{{ displayName() }}</div>
              <div class="profile-role">{{ authService.roleLabel() }}</div>
            </div>
            <span class="chevron" [class.rotated]="openMenu() === 'profile'">⌄</span>
          </button>

          <div class="origin-menu profile-menu" [class.open]="openMenu() === 'profile'" (click)="$event.stopPropagation()">
            <div class="profile-menu-head">
              <div class="menu-title">{{ displayName() }}</div>
              <div class="profile-menu-role" *ngIf="authService.isAuthenticated()">{{ authService.roleLabel() }}</div>
            </div>
            <a
              *ngIf="!authService.isAuthenticated()"
              routerLink="/login"
              (click)="openMenu.set(null)"
              class="menu-item menu-link">
              Sign in / Register
            </a>
            <button
              *ngIf="authService.isAuthenticated()"
              type="button"
              class="menu-item menu-btn signout-btn"
              (click)="signOut()">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>
              </svg>
              <span>{{ themeService.t('Sign out', 'साइन आउट') }}</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  `,
  styles: [`
    .topbar { position: fixed; top: 0; left: 224px; right: 0; height: 64px; background: color-mix(in srgb, var(--bg-surface, #FAF9F6) 86%, transparent); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); border-bottom: 1px solid var(--border-color, #ECEAE4); display: flex; align-items: center; justify-content: space-between; padding: 0 28px; box-sizing: border-box; z-index: 25; transition: left 0.28s cubic-bezier(0.22, 1, 0.36, 1); }
    .topbar.expanded { left: 0; padding-left: 64px; }
    @media (max-width: 768px) {
      .topbar, .topbar.expanded { left: 0 !important; padding: 0 12px 0 56px; }
      .menu-toggle-btn { top: 15px; left: 12px; z-index: 50; }
      .notices-menu, .prefs-menu { position: fixed !important; top: 64px !important; left: 12px !important; right: 12px !important; width: auto !important; min-width: 0 !important; max-height: calc(100vh - 80px) !important; }
    }
    @media (max-width: 560px) {
      .profile-info, .chevron, .prefs-label { display: none; }
      .profile-trigger { padding: 4px !important; }
      .topbar-actions { gap: 8px; }
    }
    @media (max-width: 480px) {
      .crumb-muted, .crumb-sep { display: none; }
      .breadcrumb { min-width: 0; }
      .crumb-active { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 140px; }
    }
    .topbar-left { display: flex; align-items: center; gap: 12px; }
    .menu-toggle-btn {
      position: fixed;
      top: 18px;
      left: 14px;
      z-index: 40;
      width: 34px;
      height: 34px;
      border-radius: 9px;
      border: 1px solid var(--border-color, #E6E3DC);
      background: var(--bg-card, #FFFFFF);
      color: var(--text-primary, #1C1B18);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: background 0.25s ease, color 0.25s ease, border-color 0.25s ease, transform 0.16s ease;
    }
    .menu-toggle-btn.on-sidebar {
      background: var(--sidebar-toggle-bg, rgba(255, 255, 255, 0.85));
      border-color: var(--sidebar-border, #DFD9C9);
      color: var(--sidebar-brand, #142B21);
    }
    .menu-toggle-btn.on-sidebar:hover {
      background: var(--sidebar-hover-bg, rgba(46, 111, 82, 0.12));
    }
    .menu-toggle-btn:not(.on-sidebar):hover { background: var(--bg-hover, #F1EFE9); }
    .menu-svg {
      transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .menu-svg.rotated {
      transform: rotate(180deg);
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
    .bell-btn {
      position: relative;
      width: 34px;
      height: 34px;
      border-radius: 50%;
      border: 1px solid var(--border-color, #E6E3DC);
      background: var(--bg-card, #FFFFFF);
      color: var(--text-primary, #1C1B18);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    .bell-dot {
      position: absolute;
      top: 6px;
      right: 7px;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #D97706;
    }
    .notices-menu { width: 310px !important; min-width: 310px !important; max-height: 360px; overflow-y: auto; }
    .notice-empty { padding: 10px; font-size: 12.5px; color: var(--text-muted, #78766E); }
    .notice-item { padding: 8px 10px; border-radius: 8px; background: var(--bg-surface, #FAF9F6); margin-bottom: 6px; }
    .notice-kind { font-size: 11px; font-weight: 700; color: #2E6F52; margin-bottom: 2px; }
    .ann-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 6px; }
    .ann-del-btn { border: none; background: transparent; color: var(--text-muted, #78766E); font-size: 11.5px; line-height: 1; padding: 2px 5px; border-radius: 5px; cursor: pointer; flex-shrink: 0; }
    .ann-del-btn:hover { background: rgba(180, 35, 24, 0.12); color: #B42318; }
    .ann-del-btn:disabled { opacity: 0.4; cursor: not-allowed; }
    .notice-msg { font-size: 12.5px; color: var(--text-primary, #1C1B18); }
    .ann-form { display: flex; flex-direction: column; gap: 6px; padding: 6px 4px 10px; border-bottom: 1px solid var(--border-color, #ECEAE4); margin-bottom: 8px; }
    .ann-form input, .ann-form textarea { border: 1px solid var(--border-color, #E2DFD7); background: var(--bg-surface, #FAF9F6); color: var(--text-primary, #161614); border-radius: 8px; padding: 6px 8px; font-size: 12.5px; font-family: inherit; outline: none; }
    .ann-btn { background: linear-gradient(135deg, #255A42 0%, #173C2B 100%); color: #F5E6C8; border: 1px solid rgba(217, 179, 118, 0.3); border-radius: 8px; padding: 6px 10px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .ann-btn:disabled { opacity: 0.6; cursor: not-allowed; }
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
      width: 100%;
      min-width: 100%;
      box-sizing: border-box;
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
    .profile-menu {
      width: max-content !important;
      min-width: 196px !important;
      max-width: calc(100vw - 24px);
      z-index: 55;
      padding: 8px;
      border-radius: 14px;
    }
    .profile-menu-head {
      padding: 4px 10px 8px;
      margin-bottom: 4px;
      border-bottom: 1px solid var(--border-color, #ECEAE4);
    }
    .profile-menu-head .menu-title {
      padding: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 220px;
    }
    .profile-menu-role {
      font-size: 11.5px;
      font-weight: 500;
      color: var(--text-muted, #78766E);
      margin-top: 2px;
      white-space: nowrap;
    }
    .signout-btn {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 600;
      white-space: nowrap;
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
    .duration-box {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 8px 10px;
      border-radius: 9px;
      background: var(--bg-surface, #FAF9F6);
      border: 1px solid var(--border-color, #E2DFD7);
    }
    .duration-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 11.5px;
      font-weight: 600;
      color: var(--text-muted, #6E6C64);
    }
    .duration-badge {
      background: #122B22;
      color: #D9F2B4;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .duration-slider-wrap {
      position: relative;
      height: 20px;
      display: flex;
      align-items: center;
    }
    .duration-track {
      width: 100%;
      height: 7px;
      border-radius: 999px;
      background: var(--border-color, #E2DFD7);
      overflow: hidden;
    }
    .duration-fill {
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, #2E6F52 0%, #A5C98E 100%);
      transition: width 0.24s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .duration-thumb {
      position: absolute;
      top: 50%;
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: #122B22;
      border: 2px solid #D9F2B4;
      box-shadow: 0 2px 8px rgba(18, 43, 34, 0.35);
      transform: translate(-50%, -50%);
      transition: left 0.24s cubic-bezier(0.22, 1, 0.36, 1), transform 0.16s ease, box-shadow 0.16s ease;
      pointer-events: none;
    }
    .duration-slider-wrap:hover .duration-thumb,
    .duration-slider-wrap:active .duration-thumb {
      transform: translate(-50%, -50%) scale(1.18);
      box-shadow: 0 0 0 5px rgba(165, 201, 142, 0.28);
    }
    .duration-range {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      opacity: 0;
      cursor: grab;
    }
    .duration-range:active { cursor: grabbing; }
    .duration-ticks {
      display: flex;
      justify-content: space-between;
      font-size: 10px;
      color: var(--text-muted, #78766E);
      padding: 0 2px;
    }
    .duration-ticks span { transition: color 0.18s ease, font-weight 0.18s ease; }
    .duration-ticks span.active { color: #2E6F52; font-weight: 700; }
  `]
})
export class TopbarComponent implements OnInit {
  @Input() pageTitle = 'Dashboard';
  @Input() sidebarOpen = true;
  @Output() toggleSidebar = new EventEmitter<void>();
  readonly openMenu = signal<'profile' | 'notices' | 'prefs' | null>(null);
  readonly notices = signal<{ id: string; kind: string; message: string }[]>([]);
  readonly announcements = signal<{ id: string; title: string; body: string; createdByName: string }[]>([]);
  readonly postingAnn = signal(false);
  readonly deletingAnnId = signal<string | null>(null);
  annTitle = '';
  annBody = '';
  annDurationDays = 3;

  constructor(
    public authService: AuthService,
    public tenantService: TenantService,
    public themeService: ThemeService,
    private http: HttpClient,
    private router: Router,
    private el: ElementRef<HTMLElement>
  ) {}

  ngOnInit(): void {
    if (this.authService.isAuthenticated()) {
      this.loadNotifications();
    }
  }

  toggleMenu(menu: 'profile' | 'notices' | 'prefs'): void {
    const next = this.openMenu() === menu ? null : menu;
    this.openMenu.set(next);
    if (next === 'notices') {
      this.loadNotifications();
    }
  }

  translateTitle(title: string): string {
    if (this.themeService.lang() !== 'hi') return title;
    const map: Record<string, string> = {
      'Dashboard': 'डैशबोर्ड',
      'Book catalogue': 'पुस्तक सूची',
      'Members': 'सदस्य',
      'My profile': 'मेरी प्रोफ़ाइल',
      'Borrowing': 'उधार व वापसी',
      'Holds': 'आरक्षण (होल्ड)',
      'Fines': 'जुर्माना',
      'Reports': 'रिपोर्ट',
      'Audit log': 'ऑडिट लॉग',
      'Borrowing policy': 'उधार नीति',
      'Help center': 'सहायता केंद्र'
    };
    return map[title] ?? title;
  }

  postAnnouncement(): void {
    if (!this.annTitle.trim() || !this.annBody.trim()) return;
    this.postingAnn.set(true);
    this.http.post<{ id: string; title: string; body: string; createdByName: string }>('/api/announcements', {
      title: this.annTitle,
      body: this.annBody,
      durationDays: this.annDurationDays
    }).subscribe({
      next: (created) => {
        this.announcements.update((list) => [created, ...list]);
        this.annTitle = '';
        this.annBody = '';
        this.annDurationDays = 3;
        this.postingAnn.set(false);
      },
      error: () => this.postingAnn.set(false)
    });
  }

  deleteAnnouncement(id: string): void {
    if (this.deletingAnnId()) return;
    this.deletingAnnId.set(id);
    this.http.delete(`/api/announcements/${id}`).subscribe({
      next: () => {
        this.announcements.update((list) => list.filter((a) => a.id !== id));
        this.deletingAnnId.set(null);
      },
      error: () => this.deletingAnnId.set(null)
    });
  }

  private loadNotifications(): void {
    if (!this.authService.hasPermission('loans.issue')) {
      this.http.get<{ id: string; kind: string; message: string }[]>('/api/me/notices').subscribe({
        next: (res) => this.notices.set(res),
        error: () => {}
      });
    } else {
      this.notices.set([]);
    }
    this.http.get<{ id: string; title: string; body: string; createdByName: string }[]>('/api/announcements').subscribe({
      next: (res) => this.announcements.set(res),
      error: () => {}
    });
  }

  displayName(): string {
    return (
      this.authService.jwtName() ||
      this.authService.currentUser()?.email ||
      this.authService.jwtEmail() ||
      (this.authService.isAuthenticated() ? this.authService.roleLabel() : 'Guest')
    );
  }

  userInitials(): string {
    const fullName = this.authService.jwtName();
    if (fullName) {
      const parts = fullName.split(/\s+/).filter(Boolean);
      if (parts.length >= 2) {
        return (parts[0][0] + parts[1][0]).toUpperCase();
      }
      return fullName.slice(0, 2).toUpperCase();
    }
    const email = this.authService.currentUser()?.email || this.authService.jwtEmail();
    if (email) return email.slice(0, 2).toUpperCase();
    return this.authService.isAuthenticated() ? 'ME' : 'GU';
  }

  signOut(): void {
    this.openMenu.set(null);
    this.authService.logout().subscribe({
      next: () => this.router.navigate(['/login']),
      error: () => {
        this.authService.clearTokens();
        this.router.navigate(['/login']);
      }
    });
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(e: MouseEvent): void {
    if (this.openMenu() && !this.el.nativeElement.contains(e.target as Node)) {
      this.openMenu.set(null);
    }
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      this.openMenu.set(null);
    }
  }
}
