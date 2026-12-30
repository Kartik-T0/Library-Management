import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { RouterModule } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { TenantService } from '../../core/services/tenant.service';
import { ThemeService } from '../../core/services/theme.service';
import { VelocityTiltDirective } from '../../shared/ui/velocity-tilt.directive';

interface DecorBook {
  title: string;
  genre: string;
  color: string;
  accent: string;
  height: number;
  tilt?: number;
}

@Component({
  selector: 'app-overview',
  standalone: true,
  imports: [CommonModule, RouterModule, VelocityTiltDirective],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <div class="eyebrow"><span class="dot"></span> {{ themeService.t('Library workspace', 'पुस्तकालय कार्यक्षेत्र') }}</div>
          <h1>{{ themeService.t('Library dashboard', 'पुस्तकालय डैशबोर्ड') }}</h1>
          <p class="subtitle">{{ themeService.t('Your collection, community, and circulation at a glance.', 'आपका संग्रह, सदस्य और वितरण एक नज़र में।') }}</p>
        </div>
        <div class="date-pill">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
          </svg>
          <span>{{ todayLabel }}</span>
        </div>
      </div>

      <div class="alert error" *ngIf="memberSummary()?.status && memberSummary()!.status !== 'Active'"
           style="padding:11px 14px;border-radius:10px;background:#FCECE8;border:1px solid #F2C6BC;color:#B42318;font-size:13.5px;font-weight:600;margin-bottom:16px;">
        Your membership is currently {{ memberSummary()!.status }}. Borrowing and placing holds are disabled.
      </div>

      <section class="hero" appVelocityTilt [maxTilt]="3.5">
        <div class="hero-copy">
          <div class="hero-eyebrow">✦ {{ themeService.t('THE CIRCULATION DESK', 'वितरण डेस्क') }}</div>
          <h2>{{ themeService.t('Good books. Great days.', 'अच्छी किताबें। बेहतरीन दिन।') }}</h2>
          <p>
            {{ themeService.t('Keep stories moving. Manage checkouts, track returns, and connect readers with their next favorite book.', 'कहानियों को आगे बढ़ाएँ। उधार प्रबंधित करें, वापसी ट्रैक करें और पाठकों को उनकी अगली पसंदीदा किताब से जोड़ें।') }}
          </p>
        </div>
        <div class="hero-art" aria-hidden="true">
          <svg width="220" height="145" viewBox="0 0 220 145" fill="none">
            <ellipse cx="110" cy="128" rx="85" ry="12" fill="rgba(0,0,0,0.22)"/>
            <rect x="38" y="96" width="144" height="24" rx="5" fill="#4B7A5A"/>
            <rect x="44" y="100" width="132" height="16" rx="3" fill="#6F9F7D"/>
            <rect x="48" y="72" width="124" height="24" rx="5" fill="#B9733C"/>
            <rect x="54" y="76" width="112" height="16" rx="3" fill="#D48D52"/>
            <rect x="58" y="42" width="118" height="30" rx="6" fill="#A5C98E"/>
            <rect x="64" y="46" width="106" height="22" rx="3" fill="#C7E4B0"/>
            <rect x="118" y="68" width="10" height="20" rx="2" fill="#D97706"/>
            <path d="M185 20 L189 30 L199 34 L189 38 L185 48 L181 38 L171 34 L181 30 Z" fill="#E9F5D0"/>
            <circle cx="42" cy="36" r="3" fill="#A5C98E" opacity="0.7"/>
            <circle cx="198" cy="76" r="2.5" fill="#E9F5D0" opacity="0.8"/>
          </svg>
        </div>
      </section>

      <section class="stats-grid" *ngIf="loading(); else statsLoaded">
        <div class="stat-card skeleton-card" *ngFor="let s of [1,2,3,4]">
          <div class="sk-line w-40"></div>
          <div class="sk-line w-25 tall"></div>
          <div class="sk-line w-60"></div>
        </div>
      </section>

      <ng-template #statsLoaded>
        <section class="stats-grid handoff-in">
          <div class="stat-card" appVelocityTilt [maxTilt]="4">
            <div class="stat-top">
              <span class="stat-label">{{ themeService.t('Total books', 'कुल पुस्तकें') }}</span>
              <span class="stat-icon green">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
                </svg>
              </span>
            </div>
            <div class="stat-value">{{ dashboardCounts()?.totalBooks ?? 0 }}</div>
            <div class="stat-sub">{{ themeService.t('Titles in the catalogue', 'सूची में शीर्षक') }} ({{ dashboardCounts()?.totalCopies ?? 0 }} {{ themeService.t('copies', 'प्रतियाँ') }})</div>
          </div>

          <div class="stat-card" *ngIf="authService.hasPermission('members.manage')" appVelocityTilt [maxTilt]="4">
            <div class="stat-top">
              <span class="stat-label">{{ themeService.t('Library members', 'पुस्तकालय सदस्य') }}</span>
              <span class="stat-icon purple">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
                </svg>
              </span>
            </div>
            <div class="stat-value">{{ dashboardCounts()?.totalMembers ?? 0 }}</div>
            <div class="stat-sub">{{ themeService.t('Registered readers', 'पंजीकृत पाठक') }}</div>
          </div>

          <div class="stat-card" *ngIf="!authService.hasPermission('members.manage')" appVelocityTilt [maxTilt]="4">
            <div class="stat-top">
              <span class="stat-label">{{ themeService.t('Active holds', 'सक्रिय आरक्षण') }}</span>
              <span class="stat-icon purple">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
                </svg>
              </span>
            </div>
            <div class="stat-value">{{ memberSummary()?.activeHoldsCount ?? 0 }}</div>
            <div class="stat-sub">{{ themeService.t('Books on hold', 'आरक्षित पुस्तकें') }}</div>
          </div>

          <div class="stat-card" appVelocityTilt [maxTilt]="4">
            <div class="stat-top">
              <span class="stat-label">{{ themeService.t('Active borrows', 'सक्रिय उधार') }}</span>
              <span class="stat-icon blue">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>
                </svg>
              </span>
            </div>
            <div class="stat-value">{{ dashboardCounts()?.copiesOnLoan ?? memberSummary()?.activeBorrowsCount ?? 0 }}</div>
            <div class="stat-sub">{{ themeService.t('Books currently out', 'वर्तमान में उधार दी गई पुस्तकें') }}</div>
          </div>

          <div class="stat-card" appVelocityTilt [maxTilt]="4">
            <div class="stat-top">
              <span class="stat-label">{{ themeService.t('Overdue & fines', 'विलंबित व जुर्माना') }}</span>
              <span class="stat-icon amber">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
                </svg>
              </span>
            </div>
            <div class="stat-value">{{ dashboardCounts()?.overdueBorrows ?? memberSummary()?.unpaidFinesCount ?? 0 }}</div>
            <div class="stat-sub">{{ dashboardCounts() ? (dashboardCounts()!.unpaidFinesCount + ' unpaid fine(s) · ₹' + dashboardCounts()!.unpaidFinesTotalAmount) : 'Past their due date' }}</div>
          </div>
        </section>
      </ng-template>

      <section class="decor-grid">
        <div class="decor-card nook-card" appVelocityTilt [maxTilt]="2.5">
          <div class="nook-head">
            <span class="nook-tag">✦ THE READING NOOK</span>
            <button type="button" class="quote-btn" (click)="nextQuote()">↻ New quote</button>
          </div>

          <div class="nook-body">
            <div class="nook-quote">
              <p class="quote-text">“{{ quotes[quoteIdx()].text }}”</p>
              <span class="quote-author">— {{ quotes[quoteIdx()].author }}</span>
            </div>

            <div class="nook-art" aria-hidden="true">
              <svg width="260" height="175" viewBox="0 0 260 175" fill="none">
                <defs>
                  <radialGradient id="lampGlow" cx="50%" cy="20%" r="75%">
                    <stop offset="0%" stop-color="#E5C484" stop-opacity="0.45"/>
                    <stop offset="100%" stop-color="#E5C484" stop-opacity="0"/>
                  </radialGradient>
                </defs>
                <polygon points="155,58 232,155 82,155" fill="url(#lampGlow)"/>
                <rect x="18" y="152" width="224" height="8" rx="4" fill="#3B2B1E"/>
                <rect x="182" y="142" width="38" height="10" rx="3" fill="#B88B4A"/>
                <path d="M201 142 V72 Q201 52 180 52 H164" stroke="#D9B376" stroke-width="5" stroke-linecap="round"/>
                <path d="M138 56 C142 38, 174 38, 178 56 Z" fill="#1E543D" stroke="#D9B376" stroke-width="1.5"/>
                <ellipse cx="158" cy="57" rx="14" ry="3.5" fill="#F5E6C8"/>
                <path d="M44 138 Q78 126 112 138 L112 152 Q78 142 44 152 Z" fill="#F4EFE4" stroke="#C59B57" stroke-width="1"/>
                <path d="M112 138 Q146 126 180 138 L180 152 Q146 142 112 152 Z" fill="#EAE2D0" stroke="#C59B57" stroke-width="1"/>
                <path d="M44 138 Q78 126 112 138" stroke="#C59B57" stroke-width="1.6"/>
                <path d="M112 138 Q146 126 180 138" stroke="#C59B57" stroke-width="1.6"/>
                <rect x="26" y="128" width="22" height="24" rx="4" fill="#2E6F52"/>
                <path d="M48 134 C55 134, 55 146, 48 146" stroke="#2E6F52" stroke-width="3" fill="none"/>
                <path d="M33 120 Q30 112 35 105" stroke="#D9B376" stroke-width="1.5" stroke-linecap="round" opacity="0.65"/>
                <path d="M41 118 Q44 110 39 102" stroke="#D9B376" stroke-width="1.5" stroke-linecap="round" opacity="0.5"/>
                <circle class="mote m1" cx="122" cy="84" r="2.2" fill="#E5C484"/>
                <circle class="mote m2" cx="176" cy="96" r="1.8" fill="#E5C484"/>
                <circle class="mote m3" cx="145" cy="112" r="2" fill="#F5E6C8"/>
                <circle class="mote m4" cx="95" cy="64" r="1.6" fill="#A5C98E"/>
              </svg>
            </div>
          </div>
        </div>

        <div class="decor-card shelf-card">
          <div class="nook-head">
            <span class="nook-tag">✦ CURATOR'S SHELF</span>
            <span class="shelf-hint">{{ hoveredBook() ? hoveredBook()!.title : 'Hover a spine' }}</span>
          </div>

          <div class="bookshelf-stage">
            <div class="spines-row">
              <div
                *ngFor="let b of shelfBooks"
                class="spine"
                [style.height.px]="b.height"
                [style.background]="b.color"
                [style.--spine-accent]="b.accent"
                [style.transform]="b.tilt ? 'rotate(' + b.tilt + 'deg)' : null"
                (mouseenter)="hoveredBook.set(b)"
                (mouseleave)="hoveredBook.set(null)">
                <span class="spine-band"></span>
                <span class="spine-title">{{ b.genre }}</span>
                <span class="spine-band"></span>
              </div>
            </div>
            <div class="shelf-ledge"></div>
          </div>

          <div class="quick-links">
            <a *ngIf="authService.hasPermission('books.view')" routerLink="/catalog" class="q-pill">{{ themeService.t('Catalogue', 'पुस्तक सूची') }}</a>
            <a *ngIf="authService.hasPermission('loans.issue')" routerLink="/circulation" class="q-pill">{{ themeService.t('Borrowing', 'उधार व वापसी') }}</a>
            <a *ngIf="authService.hasPermission('holds.place')" routerLink="/holds" class="q-pill">{{ themeService.t('Holds', 'आरक्षण') }}</a>
            <a *ngIf="authService.hasPermission('reports.view')" routerLink="/reports" class="q-pill">{{ themeService.t('Reports', 'रिपोर्ट') }}</a>
            <a *ngIf="authService.hasPermission('audit.view')" routerLink="/audit" class="q-pill">{{ themeService.t('Audit log', 'ऑडिट लॉग') }}</a>
          </div>
        </div>
      </section>
    </div>
  `,
  styleUrl: './overview.component.css'
})
export class OverviewComponent implements OnInit {
  readonly loading = signal(true);
  readonly quoteIdx = signal(0);
  readonly hoveredBook = signal<DecorBook | null>(null);

  readonly todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });

  readonly quotes = [
    { text: 'A library is not a luxury but one of the necessities of life.', author: 'Henry Ward Beecher' },
    { text: 'So many books, so little time.', author: 'Frank Zappa' },
    { text: 'Books are a uniquely portable magic.', author: 'Stephen King' },
    { text: 'I have always imagined that Paradise will be a kind of library.', author: 'Jorge Luis Borges' }
  ];

  readonly shelfBooks: DecorBook[] = [
    { title: '1984 — George Orwell', genre: 'Classic', color: '#1E4D3A', accent: '#E5C484', height: 118 },
    { title: 'Dune — Frank Herbert', genre: 'Sci-Fi', color: '#9A5B2F', accent: '#F5E6C8', height: 132 },
    { title: 'Clean Code — R. Martin', genre: 'Tech', color: '#274059', accent: '#93C5FD', height: 112 },
    { title: 'The Hobbit — J.R.R. Tolkien', genre: 'Fantasy', color: '#3B6E52', accent: '#D9F2B4', height: 126 },
    { title: 'Circe — Madeline Miller', genre: 'Myth', color: '#7D3C45', accent: '#F3C6B6', height: 122 },
    { title: 'Sapiens — Y.N. Harari', genre: 'History', color: '#8C6D32', accent: '#F5E6C8', height: 136 },
    { title: 'Norwegian Wood — Murakami', genre: 'Fiction', color: '#233D35', accent: '#D9B376', height: 114 },
    { title: 'Atomic Habits — J. Clear', genre: 'Growth', color: '#4B5D4E', accent: '#E5C484', height: 124, tilt: -6 }
  ];

  readonly dashboardCounts = signal<{
    totalBooks: number;
    totalCopies: number;
    copiesOnLoan: number;
    overdueBorrows: number;
    totalMembers: number;
    unpaidFinesCount: number;
    unpaidFinesTotalAmount: number;
  } | null>(null);

  readonly memberSummary = signal<{
    status: string;
    activeBorrowsCount: number;
    activeHoldsCount: number;
    unpaidFinesCount: number;
    unpaidFinesAmount: number;
  } | null>(null);

  get tenantSlug(): string {
    return this.tenantService.currentTenantSlug() || 'central';
  }

  constructor(
    public authService: AuthService,
    public themeService: ThemeService,
    private tenantService: TenantService,
    private http: HttpClient
  ) {}

  ngOnInit(): void {
    if (!this.authService.hasPermission('loans.issue')) {
      this.http.get<{
        status: string;
        activeBorrowsCount: number;
        activeHoldsCount: number;
        unpaidFinesCount: number;
        unpaidFinesAmount: number;
      }>('/api/me/summary').subscribe({
        next: (s) => {
          this.memberSummary.set(s);
          this.loading.set(false);
        },
        error: () => this.loading.set(false)
      });
      this.http.get<{
        totalBooks: number;
        totalCopies: number;
        copiesOnLoan: number;
        overdueBorrows: number;
        totalMembers: number;
        unpaidFinesCount: number;
        unpaidFinesTotalAmount: number;
      }>('/api/dashboard/counts').subscribe({
        next: (c) => this.dashboardCounts.set(c),
        error: () => {}
      });
    } else if (this.authService.hasPermission('reports.view')) {
      this.http.get<{
        totalBooks: number;
        totalCopies: number;
        copiesOnLoan: number;
        overdueBorrows: number;
        totalMembers: number;
        unpaidFinesCount: number;
        unpaidFinesTotalAmount: number;
      }>('/api/dashboard/counts').subscribe({
        next: (c) => {
          this.dashboardCounts.set(c);
          this.loading.set(false);
        },
        error: () => this.loading.set(false)
      });
    } else {
      setTimeout(() => this.loading.set(false), 250);
    }
  }

  nextQuote(): void {
    this.quoteIdx.update((i) => (i + 1) % this.quotes.length);
  }
}
