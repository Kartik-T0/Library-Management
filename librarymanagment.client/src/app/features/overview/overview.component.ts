import { AfterViewInit, Component, ElementRef, OnInit, QueryList, ViewChildren, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { VelocityTiltDirective } from '../../shared/ui/velocity-tilt.directive';
import { ProgressButtonComponent } from '../../shared/ui/progress-button.component';
import { SquashToggleComponent } from '../../shared/ui/squash-toggle.component';
import { HoldButtonComponent } from '../../shared/ui/hold-button.component';
import { MagneticDirective } from '../../shared/ui/magnetic.directive';

type LoanStatus = 'On loan' | 'Overdue' | 'Returned';

interface LoanRow {
  id: number;
  title: string;
  author: string;
  coverBg: string;
  memberInitials: string;
  memberBg: string;
  memberName: string;
  dueDate: string;
  status: LoanStatus;
}

@Component({
  selector: 'app-overview',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    VelocityTiltDirective,
    ProgressButtonComponent,
    SquashToggleComponent,
    HoldButtonComponent,
    MagneticDirective
  ],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <div class="eyebrow"><span class="dot"></span> Library workspace</div>
          <h1>Library overview</h1>
          <p class="subtitle">Your collection, community, and circulation at a glance.</p>
        </div>
        <div class="date-pill">
          <span>📅</span>
          <span>{{ todayLabel }}</span>
        </div>
      </div>

      <section class="hero" appVelocityTilt [maxTilt]="3.5">
        <div class="hero-copy">
          <div class="hero-eyebrow">✦ THE CIRCULATION DESK</div>
          <h2>Good books. Great days.</h2>
          <p>
            Keep stories moving. Manage checkouts, track returns, and connect readers with their next favorite book.
          </p>
          <app-progress-button label="+ New checkout →" doneLabel="Checkout ready" />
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
              <span class="stat-icon green">📖</span>
            </div>
            <div class="stat-value">8</div>
            <div class="stat-sub">Titles in the catalog</div>
          </div>
          <div class="stat-card" appVelocityTilt [maxTilt]="4">
            <div class="stat-top">
              <span class="stat-label">Library members</span>
              <span class="stat-icon purple">👥</span>
            </div>
            <div class="stat-value">6</div>
            <div class="stat-sub">Registered readers</div>
          </div>
          <div class="stat-card" appVelocityTilt [maxTilt]="4">
            <div class="stat-top">
              <span class="stat-label">Active borrows</span>
              <span class="stat-icon blue">⇄</span>
            </div>
            <div class="stat-value">{{ onLoanCount() }}</div>
            <div class="stat-sub">Books borrowed</div>
          </div>
          <div class="stat-card" appVelocityTilt [maxTilt]="4">
            <div class="stat-top">
              <span class="stat-label">Overdue books</span>
              <span class="stat-icon amber">🕒</span>
            </div>
            <div class="stat-value">{{ overdueCount() }}</div>
            <div class="stat-sub">Past their due date</div>
          </div>
        </section>
      </ng-template>

      <section class="activity-card">
        <div class="activity-header">
          <div>
            <h3>Borrowing activity</h3>
            <p>Review and manage borrowed books in one place.</p>
          </div>
          <div class="header-right">
            <label class="compact-toggle">
              <span>Compact</span>
              <app-squash-toggle [checked]="compactRows()" (checkedChange)="compactRows.set($event)" label="Compact table rows" />
            </label>
            <button class="view-btn" appMagnetic [magneticStrength]="0.18" type="button">View borrowing &rarr;</button>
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
              <span>🔍</span>
              <input
                type="text"
                [(ngModel)]="searchQuery"
                (focus)="loanSearchFocused.set(true)"
                (blur)="loanSearchFocused.set(false)"
                placeholder="Search borrows..." />
            </div>
            <button type="button" class="sort-btn" (click)="toggleSort()">⇅ Sort</button>
          </div>
        </div>

        <div *ngIf="loading(); else tableLoaded" class="skeleton-table">
          <div class="sk-row" *ngFor="let r of [1,2,3]"></div>
        </div>

        <ng-template #tableLoaded>
          <table class="loans-table handoff-in" [class.compact]="compactRows()">
            <thead>
              <tr>
                <th>Book title</th>
                <th>Member</th>
                <th>Due date ↓</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let loan of filteredLoans()">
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
                <td class="due-date">{{ loan.dueDate }}</td>
                <td>
                  <span class="status-pill" [ngClass]="loan.status.toLowerCase().replace(' ', '-')">
                    • {{ loan.status }}
                  </span>
                </td>
                <td class="more-cell">
                  <div class="row-menu-anchor">
                    <button
                      type="button"
                      class="more-btn"
                      aria-label="Loan actions"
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
    { key: 'On loan', label: 'Borrowed' },
    { key: 'Overdue', label: 'Overdue' },
    { key: 'Returned', label: 'Returned' }
  ];

  readonly loading = signal(true);
  readonly activeTab = signal<'All' | LoanStatus>('All');
  readonly compactRows = signal(false);
  readonly loanSearchFocused = signal(false);
  readonly openRowMenuId = signal<number | null>(null);
  readonly pillLeft = signal(0);
  readonly pillWidth = signal(92);

  searchQuery = '';
  private sortAsc = true;

  readonly loans = signal<LoanRow[]>([
    {
      id: 1,
      title: 'The Midnight Library',
      author: 'Matt Haig',
      coverBg: '#274E3E',
      memberInitials: 'OR',
      memberBg: '#FCECD9',
      memberName: 'Olivia Rhye',
      dueDate: 'Dec 22, 2026',
      status: 'On loan'
    },
    {
      id: 2,
      title: 'The Creative Act',
      author: 'Rick Rubin',
      coverBg: '#C46C42',
      memberInitials: 'PB',
      memberBg: '#EFE9FB',
      memberName: 'Phoenix Baker',
      dueDate: 'Dec 12, 2026',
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
      dueDate: 'Dec 25, 2026',
      status: 'Returned'
    }
  ]);

  readonly onLoanCount = computed(() => this.loans().filter((l) => l.status === 'On loan').length);
  readonly overdueCount = computed(() => this.loans().filter((l) => l.status === 'Overdue').length);

  readonly filteredLoans = computed(() => {
    const tab = this.activeTab();
    const q = this.searchQuery.trim().toLowerCase();
    return this.loans()
      .filter((l) => tab === 'All' || l.status === tab)
      .filter((l) => !q || l.title.toLowerCase().includes(q) || l.memberName.toLowerCase().includes(q))
      .sort((a, b) => (this.sortAsc ? a.title.localeCompare(b.title) : b.title.localeCompare(a.title)));
  });

  ngOnInit(): void {
    setTimeout(() => this.loading.set(false), 450);
  }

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
    this.sortAsc = !this.sortAsc;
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
