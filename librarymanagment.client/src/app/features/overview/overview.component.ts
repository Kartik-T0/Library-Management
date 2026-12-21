import { AfterViewInit, Component, ElementRef, OnInit, QueryList, ViewChildren, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../core/services/auth.service';
import { VelocityTiltDirective } from '../../shared/ui/velocity-tilt.directive';
import { HoldButtonComponent } from '../../shared/ui/hold-button.component';
import { MagneticDirective } from '../../shared/ui/magnetic.directive';

type LoanStatus = 'Borrowed' | 'Overdue' | 'Returned';

interface LoanRow {
  id: number;
  title: string;
  author: string;
  coverBg: string;
  memberInitials: string;
  memberBg: string;
  memberName: string;
  borrowedDate: string;
  dueDate: string;
  returnedDate: string | null;
  overdueDays: number;
  fineAmount: number;
  status: LoanStatus;
}

@Component({
  selector: 'app-overview',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    VelocityTiltDirective,
    HoldButtonComponent,
    MagneticDirective
  ],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <div class="eyebrow"><span class="dot"></span> Library workspace</div>
          <h1>Library dashboard</h1>
          <p class="subtitle">Your collection, community, and circulation at a glance.</p>
        </div>
        <div class="date-pill">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
          </svg>
          <span>{{ todayLabel }}</span>
        </div>
      </div>

      <div class="alert error" *ngIf="memberSummary()?.status && memberSummary()!.status !== 'Active'"
           style="padding:11px 14px;border-radius:10px;background:rgba(220,38,38,0.14);border:1px solid rgba(248,113,113,0.35);color:#FCA5A5;font-size:13.5px;font-weight:600;margin-bottom:16px;">
        Your membership is currently {{ memberSummary()!.status }}. Borrowing and placing holds are disabled.
      </div>

      <section class="hero" appVelocityTilt [maxTilt]="3.5">
        <div class="hero-copy">
          <div class="hero-eyebrow">✦ THE CIRCULATION DESK</div>
          <h2>Good books. Great days.</h2>
          <p>
            Keep stories moving. Manage checkouts, track returns, and connect readers with their next favorite book.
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
              <span class="stat-label">Total books</span>
              <span class="stat-icon green">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
                </svg>
              </span>
            </div>
            <div class="stat-value">{{ dashboardCounts()?.totalBooks ?? 0 }}</div>
            <div class="stat-sub">Titles in the catalogue ({{ dashboardCounts()?.totalCopies ?? 0 }} copies)</div>
          </div>
          <div class="stat-card" *ngIf="authService.hasPermission('members.manage')" appVelocityTilt [maxTilt]="4">
            <div class="stat-top">
              <span class="stat-label">Library members</span>
              <span class="stat-icon purple">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
                </svg>
              </span>
            </div>
            <div class="stat-value">{{ dashboardCounts()?.totalMembers ?? 0 }}</div>
            <div class="stat-sub">Registered readers</div>
          </div>
          <div class="stat-card" *ngIf="!authService.hasPermission('members.manage')" appVelocityTilt [maxTilt]="4">
            <div class="stat-top">
              <span class="stat-label">Active holds</span>
              <span class="stat-icon purple">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
                </svg>
              </span>
            </div>
            <div class="stat-value">{{ memberSummary()?.activeHoldsCount ?? 0 }}</div>
            <div class="stat-sub">Books on hold</div>
          </div>
          <div class="stat-card" appVelocityTilt [maxTilt]="4">
            <div class="stat-top">
              <span class="stat-label">Active borrows</span>
              <span class="stat-icon blue">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>
                </svg>
              </span>
            </div>
            <div class="stat-value">{{ dashboardCounts()?.copiesOnLoan ?? onLoanCount() }}</div>
            <div class="stat-sub">Books borrowed</div>
          </div>
          <div class="stat-card" appVelocityTilt [maxTilt]="4">
            <div class="stat-top">
              <span class="stat-label">Overdue books</span>
              <span class="stat-icon amber">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
                </svg>
              </span>
            </div>
            <div class="stat-value">{{ dashboardCounts()?.overdueBorrows ?? overdueCount() }}</div>
            <div class="stat-sub">{{ dashboardCounts() ? (dashboardCounts()!.unpaidFinesCount + ' unpaid fine(s) · ₹' + dashboardCounts()!.unpaidFinesTotalAmount) : 'Past their due date' }}</div>
          </div>
        </section>
      </ng-template>

      <section class="activity-card">
        <div class="activity-header">
          <div>
            <h3>Borrowing activity</h3>
            <p>Review and manage borrowed books in one place.</p>
          </div>
        </div>

        <div class="activity-controls">
          <div class="tabs">
            <span
              class="gliding-pill"
              [style.width.px]="pillWidth()"
              [style.transform]="'translateX(' + pillLeft() + 'px)'">
            </span>
            <button
              #tabBtn
              *ngFor="let t of tabs"
              type="button"
              class="tab"
              [class.active]="activeTab() === t.key"
              (click)="selectTab(t.key)">
              {{ t.label }}
              <span [class]="t.key === 'All' ? 'badge' : 'count'">{{ countFor(t.key) }}</span>
            </button>
          </div>

          <div class="table-actions">
            <div class="search-loans" [class.expanded]="loanSearchFocused()">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color:#78766E;flex-shrink:0;" aria-hidden="true">
                <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
              </svg>
              <input
                type="text"
                [ngModel]="searchQuery()"
                (ngModelChange)="searchQuery.set($event)"
                (focus)="loanSearchFocused.set(true)"
                (blur)="loanSearchFocused.set(false)"
                placeholder="Search by book or borrower..." />
            </div>
            <button type="button" class="sort-btn" (click)="toggleSort()">⇅ Sort</button>
          </div>
        </div>

        <div *ngIf="loading(); else tableLoaded" class="skeleton-table">
          <div class="sk-row" *ngFor="let r of [1,2,3]"></div>
        </div>

        <ng-template #tableLoaded>
          <table class="loans-table handoff-in">
            <thead>
              <tr>
                <th>Book title</th>
                <th>Member</th>
                <th>Borrowed</th>
                <th>Due date {{ sortAsc() ? '↑' : '↓' }}</th>
                <th>Returned</th>
                <th>Fine</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let loan of filteredLoans()" style="cursor:pointer" (click)="selectedLoan.set(loan)">
                <td>
                  <div class="book-cell">
                    <div class="book-cover" [style.background]="loan.coverBg">✦</div>
                    <div>
                      <div class="book-title">{{ loan.title }}</div>
                      <div class="book-author">{{ loan.author }}</div>
                    </div>
                  </div>
                </td>
                <td>
                  <div class="member-cell">
                    <span class="member-avatar" [style.background]="loan.memberBg">{{ loan.memberInitials }}</span>
                    <span>{{ loan.memberName }}</span>
                  </div>
                </td>
                <td class="due-date">{{ loan.borrowedDate }}</td>
                <td class="due-date">{{ loan.dueDate }}</td>
                <td class="due-date">{{ loan.returnedDate || '—' }}</td>
                <td class="due-date">
                  <span *ngIf="loan.fineAmount > 0; else noOverviewFine" style="color:#B42318;font-weight:600">
                    ₹{{ loan.fineAmount | number:'1.2-2' }} ({{ loan.overdueDays }}d)
                  </span>
                  <ng-template #noOverviewFine>—</ng-template>
                </td>
                <td>
                  <span class="status-pill" [ngClass]="loan.status.toLowerCase().replace(' ', '-')">
                    • {{ loan.status }}
                  </span>
                </td>
                <td class="more-cell" (click)="$event.stopPropagation()">
                  <div class="row-menu-anchor">
                    <button
                      type="button"
                      class="more-btn"
                      aria-label="Borrow actions"
                      (click)="toggleRowMenu(loan.id)">•••</button>
                    <div class="row-origin-menu" [class.open]="openRowMenuId() === loan.id">
                      <app-hold-button
                        *ngIf="loan.status !== 'Returned'"
                        label="Hold to return"
                        confirmedLabel="✓ Returned"
                        (confirmedAction)="markReturned(loan.id)" />
                      <span class="menu-note" *ngIf="loan.status === 'Returned'">Already returned</span>
                    </div>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </ng-template>
      </section>

      <div *ngIf="selectedLoan() as detail" (click)="selectedLoan.set(null)"
           style="position:fixed;inset:0;background:rgba(16,20,18,0.55);display:flex;align-items:center;justify-content:center;z-index:60;padding:20px;">
        <div (click)="$event.stopPropagation()"
             style="background:var(--bg-card,#fff);border:1px solid var(--border-color,#ECEAE4);color:var(--text-primary,#161614);border-radius:16px;padding:24px;max-width:520px;width:100%;box-shadow:0 20px 50px rgba(0,0,0,0.28);">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:16px;">
            <div>
              <div style="font-size:12px;font-weight:600;color:#2E6F52;">Borrow details</div>
              <h2 style="margin:4px 0 2px;font-size:20px;">{{ detail.title }}</h2>
              <div style="font-size:13px;color:var(--text-muted,#6E6C64);">{{ detail.author }}</div>
            </div>
            <button type="button" (click)="selectedLoan.set(null)"
                    style="border:1px solid var(--border-color,#E2DFD7);background:var(--bg-surface,#FAF9F6);color:var(--text-primary,#161614);border-radius:8px;width:32px;height:32px;cursor:pointer;font-weight:700;">✕</button>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
            <div style="background:var(--bg-surface,#FAF9F6);border:1px solid var(--border-color,#ECEAE4);border-radius:10px;padding:10px 12px;">
              <div style="font-size:11.5px;color:var(--text-muted,#78766E);font-weight:600;">Member</div>
              <div style="font-size:13.5px;font-weight:600;">{{ detail.memberName }}</div>
            </div>
            <div style="background:var(--bg-surface,#FAF9F6);border:1px solid var(--border-color,#ECEAE4);border-radius:10px;padding:10px 12px;">
              <div style="font-size:11.5px;color:var(--text-muted,#78766E);font-weight:600;">Status</div>
              <div style="font-size:13.5px;font-weight:600;">{{ detail.status }}</div>
            </div>
            <div style="background:var(--bg-surface,#FAF9F6);border:1px solid var(--border-color,#ECEAE4);border-radius:10px;padding:10px 12px;">
              <div style="font-size:11.5px;color:var(--text-muted,#78766E);font-weight:600;">Borrowed date</div>
              <div style="font-size:13.5px;font-weight:600;">{{ detail.borrowedDate }}</div>
            </div>
            <div style="background:var(--bg-surface,#FAF9F6);border:1px solid var(--border-color,#ECEAE4);border-radius:10px;padding:10px 12px;">
              <div style="font-size:11.5px;color:var(--text-muted,#78766E);font-weight:600;">Due date</div>
              <div style="font-size:13.5px;font-weight:600;">{{ detail.dueDate }}</div>
            </div>
            <div style="background:var(--bg-surface,#FAF9F6);border:1px solid var(--border-color,#ECEAE4);border-radius:10px;padding:10px 12px;">
              <div style="font-size:11.5px;color:var(--text-muted,#78766E);font-weight:600;">Returned date</div>
              <div style="font-size:13.5px;font-weight:600;">{{ detail.returnedDate || 'Not yet returned' }}</div>
            </div>
            <div style="background:var(--bg-surface,#FAF9F6);border:1px solid var(--border-color,#ECEAE4);border-radius:10px;padding:10px 12px;">
              <div style="font-size:11.5px;color:var(--text-muted,#78766E);font-weight:600;">Fine accumulated</div>
              <div style="font-size:13.5px;font-weight:600;" [style.color]="detail.fineAmount > 0 ? '#F87171' : 'var(--text-primary,#161614)'">
                ₹{{ detail.fineAmount | number:'1.2-2' }} ({{ detail.overdueDays }}d overdue)
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styleUrl: './overview.component.css'
})
export class OverviewComponent implements OnInit, AfterViewInit {
  @ViewChildren('tabBtn') tabButtons!: QueryList<ElementRef<HTMLButtonElement>>;

  readonly todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric'
  });

  readonly tabs: { key: 'All' | LoanStatus; label: string }[] = [
    { key: 'All', label: 'All borrows' },
    { key: 'Borrowed', label: 'Borrowed' },
    { key: 'Overdue', label: 'Overdue' },
    { key: 'Returned', label: 'Returned' }
  ];

  readonly loading = signal(true);
  readonly activeTab = signal<'All' | LoanStatus>('All');
  readonly loanSearchFocused = signal(false);
  readonly openRowMenuId = signal<number | null>(null);
  readonly selectedLoan = signal<LoanRow | null>(null);
  readonly pillLeft = signal(0);
  readonly pillWidth = signal(92);

  readonly searchQuery = signal('');
  readonly sortAsc = signal(true);

  readonly loans = signal<LoanRow[]>([
    {
      id: 1,
      title: 'The Midnight Library',
      author: 'Matt Haig',
      coverBg: '#274E3E',
      memberInitials: 'OR',
      memberBg: '#FCECD9',
      memberName: 'Olivia Rhye',
      borrowedDate: 'Dec 8, 2026',
      dueDate: 'Dec 22, 2026',
      returnedDate: null,
      overdueDays: 0,
      fineAmount: 0,
      status: 'Borrowed'
    },
    {
      id: 2,
      title: 'The Creative Act',
      author: 'Rick Rubin',
      coverBg: '#C46C42',
      memberInitials: 'PB',
      memberBg: '#EFE9FB',
      memberName: 'Phoenix Baker',
      borrowedDate: 'Nov 28, 2026',
      dueDate: 'Dec 12, 2026',
      returnedDate: null,
      overdueDays: 4,
      fineAmount: 20,
      status: 'Overdue'
    },
    {
      id: 3,
      title: 'Tomorrow, and Tomorrow, and Tomorrow',
      author: 'Gabrielle Zevin',
      coverBg: '#2E4057',
      memberInitials: 'LS',
      memberBg: '#E6F4EA',
      memberName: 'Lana Steiner',
      borrowedDate: 'Dec 11, 2026',
      dueDate: 'Dec 25, 2026',
      returnedDate: 'Dec 15, 2026',
      overdueDays: 0,
      fineAmount: 0,
      status: 'Returned'
    }
  ]);

  readonly onLoanCount = computed(() => this.loans().filter((l) => l.status === 'Borrowed').length);
  readonly overdueCount = computed(() => this.loans().filter((l) => l.status === 'Overdue').length);

  readonly filteredLoans = computed(() => {
    const tab = this.activeTab();
    const q = this.searchQuery().trim().toLowerCase();
    const asc = this.sortAsc();
    return this.loans()
      .filter((l) => tab === 'All' || l.status === tab)
      .filter((l) => !q || l.title.toLowerCase().includes(q) || l.memberName.toLowerCase().includes(q))
      .sort((a, b) => {
        const da = new Date(a.dueDate).getTime();
        const db = new Date(b.dueDate).getTime();
        return asc ? da - db : db - da;
      });
  });

  constructor(public authService: AuthService, private http: HttpClient) {}

  ngOnInit(): void {
    if (!this.authService.hasPermission('loans.issue')) {
      this.loans.set([]);
      this.http.get<{
        status: string;
        activeBorrowsCount: number;
        activeHoldsCount: number;
        unpaidFinesCount: number;
        unpaidFinesAmount: number;
      }>('/api/me/summary').subscribe({
        next: (s) => {
          this.memberSummary.set(s);
        },
        error: () => {}
      });
      this.http.get<{ items: {
        id: string;
        bookTitle: string;
        issuedOnUtc: string;
        dueOnUtc: string;
        returnedOnUtc: string | null;
        overdueDays: number;
        fineAccumulated: number;
        status: string;
      }[] }>('/api/me/borrows?page=1&pageSize=30').subscribe({
        next: (res) => {
          this.loans.set(res.items.map((item, idx) => ({
            id: idx + 1,
            title: item.bookTitle,
            author: '',
            coverBg: '#274E3E',
            memberInitials: 'ME',
            memberBg: '#E2F0D9',
            memberName: 'You',
            borrowedDate: new Date(item.issuedOnUtc).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
            dueDate: new Date(item.dueOnUtc).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
            returnedDate: item.returnedOnUtc ? new Date(item.returnedOnUtc).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : null,
            overdueDays: item.overdueDays,
            fineAmount: item.fineAccumulated,
            status: item.status === 'Open' ? 'Borrowed' : 'Returned'
          })));
          this.loading.set(false);
        },
        error: () => this.loading.set(false)
      });
    } else {
      if (this.authService.hasPermission('reports.view')) {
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
        setTimeout(() => this.loading.set(false), 300);
      }
    }
  }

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

  ngAfterViewInit(): void {
    setTimeout(() => this.updatePillPosition(), 0);
  }

  selectTab(tab: 'All' | LoanStatus): void {
    this.activeTab.set(tab);
    this.updatePillPosition();
  }

  countFor(key: 'All' | LoanStatus): number {
    const all = this.loans();
    return key === 'All' ? all.length : all.filter((l) => l.status === key).length;
  }

  toggleSort(): void {
    this.sortAsc.update((v) => !v);
  }

  toggleRowMenu(id: number): void {
    this.openRowMenuId.set(this.openRowMenuId() === id ? null : id);
  }

  markReturned(id: number): void {
    this.loans.update((rows) =>
      rows.map((r) => (r.id === id ? { ...r, status: 'Returned' as LoanStatus } : r))
    );
    setTimeout(() => this.openRowMenuId.set(null), 500);
  }

  private updatePillPosition(): void {
    const idx = this.tabs.findIndex((t) => t.key === this.activeTab());
    const btn = this.tabButtons?.toArray()[idx]?.nativeElement;
    if (btn) {
      this.pillLeft.set(btn.offsetLeft - 4);
      this.pillWidth.set(btn.offsetWidth);
    }
  }
}
