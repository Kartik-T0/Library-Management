import { AfterViewInit, Component, ElementRef, HostListener, OnInit, QueryList, ViewChildren, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { HoldButtonComponent } from '../../shared/ui/hold-button.component';
import { MagneticDirective } from '../../shared/ui/magnetic.directive';
import { ThemeService } from '../../core/services/theme.service';

interface LoanItem {
  id: string;
  bookCopyId: string;
  barcode: string;
  bookTitle: string;
  memberId: string;
  memberName: string;
  issuedOnUtc: string;
  dueOnUtc: string;
  returnedOnUtc: string | null;
  renewalCount: number;
  status: string;
  overdueDays: number;
  fineAccumulated: number;
  currency: string;
}

interface PagedLoans {
  items: LoanItem[];
  totalCount: number;
}

@Component({
  selector: 'app-circulation',
  standalone: true,
  imports: [CommonModule, FormsModule, HoldButtonComponent, MagneticDirective],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <div class="eyebrow"><span class="dot"></span> {{ themeService.t('Borrowing', 'उधार व वापसी') }}</div>
          <h1>{{ themeService.t('Borrows & returns', 'उधार और वापसी') }}</h1>
          <p class="subtitle">{{ themeService.t('Lend books to members, process renewals, and track overdue returns.', 'सदस्यों को पुस्तकें दें, नवीनीकरण करें और बकाया वापसी ट्रैक करें।') }}</p>
        </div>
        <button type="button" appMagnetic class="add-btn" (click)="showIssue.set(!showIssue())">
          {{ showIssue() ? themeService.t('Close', 'बंद करें') : themeService.t('+ Borrow book', '+ पुस्तक उधार दें') }}
        </button>
      </div>

      <div class="alert error" *ngIf="error()">{{ error() }}</div>
      <div class="alert success" *ngIf="info()">{{ info() }}</div>

      <form *ngIf="showIssue()" (ngSubmit)="issueLoan()" class="card form-card">
        <h3>{{ themeService.t('Borrow a book copy', 'पुस्तक की प्रति उधार दें') }}</h3>
        <div class="grid-2">
          <div class="ac-wrap">
            <label>
              <span>Member</span>
              <input
                [(ngModel)]="memberQuery"
                (ngModelChange)="onMemberQueryChange($event)"
                (focus)="memberDropdownOpen.set(true)"
                (keydown)="onMemberKeydown($event)"
                name="mquery"
                autocomplete="off"
                placeholder="Type member name, email, or ID..." />
            </label>
            <div class="ac-dropdown" *ngIf="memberDropdownOpen() && filteredMembers().length > 0">
              <button
                type="button"
                class="ac-item"
                [class.highlighted]="i === memberActiveIdx()"
                *ngFor="let m of filteredMembers(); let i = index"
                (mouseenter)="memberActiveIdx.set(i)"
                (click)="selectMember(m)">
                <span class="ac-title">{{ m.firstName }} {{ m.lastName }}</span>
                <span class="ac-sub">{{ m.membershipId }} · {{ m.email }}</span>
              </button>
            </div>
          </div>

          <div class="ac-wrap">
            <label>
              <span>Book</span>
              <input
                [(ngModel)]="bookQuery"
                (ngModelChange)="onBookQueryChange($event)"
                (focus)="bookDropdownOpen.set(true)"
                (keydown)="onBookKeydown($event)"
                name="bquery"
                autocomplete="off"
                placeholder="Type book title, author, or ISBN..." />
            </label>
            <div class="ac-dropdown" *ngIf="bookDropdownOpen() && filteredBooks().length > 0">
              <button
                type="button"
                class="ac-item"
                [class.highlighted]="i === bookActiveIdx()"
                *ngFor="let b of filteredBooks(); let i = index"
                (mouseenter)="bookActiveIdx.set(i)"
                (click)="selectBook(b)">
                <span class="ac-title">{{ b.title }}</span>
                <span class="ac-sub">{{ b.author }} · ISBN {{ b.isbn }}</span>
              </button>
            </div>
            <div class="sub" style="margin-top:4px;" *ngIf="selectedCopyHint()">{{ selectedCopyHint() }}</div>
          </div>
        </div>
        <button type="submit" class="save-btn" [disabled]="!issueForm.memberId || !issueForm.bookCopyId">Confirm borrow</button>
      </form>

      <div class="card">
        <div class="tabs">
          <span
            class="gliding-pill"
            [style.width.px]="pillWidth()"
            [style.transform]="'translateX(' + pillLeft() + 'px)'">
          </span>
          <button #tabBtn *ngFor="let t of tabs" type="button" [class.active]="tab() === t.key" (click)="setTab(t.key)">
            {{ t.label }}
          </button>
        </div>

        <div class="table-wrap" *ngIf="!loading(); else skel" [class.refreshing]="refreshing()">
          <table class="loans-table resp-table">
          <thead>
            <tr>
              <th>{{ themeService.t('Book / Barcode', 'पुस्तक / बारकोड') }}</th>
              <th>{{ themeService.t('Member', 'सदस्य') }}</th>
              <th>{{ themeService.t('Borrowed', 'उधार तिथि') }}</th>
              <th>{{ themeService.t('Due date', 'नियत तिथि') }}</th>
              <th>{{ themeService.t('Returned', 'वापसी तिथि') }}</th>
              <th>{{ themeService.t('Fine', 'जुर्माना') }}</th>
              <th>{{ themeService.t('Status', 'स्थिति') }}</th>
              <th>{{ themeService.t('Actions', 'कार्रवाई') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let l of loans()" class="clickable-row" (click)="selectedLoan.set(l)">
              <td data-label="Book">
                <div>
                  <div class="title">{{ l.bookTitle }}</div>
                  <div class="sub mono">{{ l.barcode }}</div>
                </div>
              </td>
              <td data-label="Member">{{ l.memberName }}</td>
              <td data-label="Borrowed">{{ l.issuedOnUtc | date:'mediumDate' }}</td>
              <td data-label="Due date">{{ l.dueOnUtc | date:'mediumDate' }}</td>
              <td data-label="Returned">{{ l.returnedOnUtc ? (l.returnedOnUtc | date:'mediumDate') : '—' }}</td>
              <td data-label="Fine">
                <span class="fine-badge" *ngIf="l.fineAccumulated > 0; else noFine">
                  {{ l.currency }} {{ l.fineAccumulated | number:'1.2-2' }}
                  <small>({{ l.overdueDays }}d)</small>
                </span>
                <ng-template #noFine><span class="sub">—</span></ng-template>
              </td>
              <td data-label="Status"><span class="pill" [ngClass]="l.status.toLowerCase()">• {{ l.status === 'Open' ? 'Borrowed' : l.status }}</span></td>
              <td class="actions-cell" [class.empty-actions]="l.status !== 'Open'" (click)="$event.stopPropagation()">
                <div class="actions" *ngIf="l.status === 'Open'">
                  <button type="button" class="mini-btn" (click)="renewLoan(l.id)">Renew</button>
                  <app-hold-button
                    label="Hold to return"
                    confirmedLabel="✓ Returned"
                    (confirmedAction)="returnLoan(l.id)" />
                </div>
              </td>
            </tr>
          </tbody>
          </table>
        </div>

        <ng-template #skel>
          <div class="sk-row" *ngFor="let r of [1,2,3]"></div>
        </ng-template>
      </div>

      <div class="modal-backdrop" *ngIf="selectedLoan() as loan" (click)="selectedLoan.set(null)">
        <div class="modal-card" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <div>
              <div class="eyebrow"><span class="dot"></span> Borrow details</div>
              <h2>{{ loan.bookTitle }}</h2>
              <p class="sub mono">{{ loan.barcode }}</p>
            </div>
            <button type="button" class="close-btn" (click)="selectedLoan.set(null)">✕</button>
          </div>
          <div class="detail-grid">
            <div class="detail-item">
              <span class="detail-label">Member</span>
              <span class="detail-value">{{ loan.memberName }}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">Status</span>
              <span class="detail-value">{{ loan.status === 'Open' ? 'Borrowed' : loan.status }}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">Borrowed date</span>
              <span class="detail-value">{{ loan.issuedOnUtc | date:'medium' }}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">Due date</span>
              <span class="detail-value">{{ loan.dueOnUtc | date:'medium' }}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">Returned date</span>
              <span class="detail-value">{{ loan.returnedOnUtc ? (loan.returnedOnUtc | date:'medium') : 'Not yet returned' }}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">Renewals used</span>
              <span class="detail-value">{{ loan.renewalCount }}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">Overdue days</span>
              <span class="detail-value">{{ loan.overdueDays }}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">Fine accumulated</span>
              <span class="detail-value" [class.fine-text]="loan.fineAccumulated > 0">
                {{ loan.currency }} {{ loan.fineAccumulated | number:'1.2-2' }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .page { padding: 26px 32px 40px; max-width: 1180px; }
    .page-header { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 20px; }
    .eyebrow { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: #2E6F52; margin-bottom: 6px; }
    .dot { width: 6px; height: 6px; border-radius: 50%; background: #2E6F52; }
    h1 { margin: 0; font-size: 28px; color: #161614; }
    .subtitle { margin: 4px 0 0; font-size: 13.5px; color: #6E6C64; }
    .add-btn, .save-btn {
      background: #122B22; color: #D9F2B4; border: none; border-radius: 999px;
      padding: 10px 18px; font-size: 13.5px; font-weight: 600; cursor: pointer;
    }
    .card { background: #FFFFFF; border: 1px solid #ECEAE4; border-radius: 14px; padding: 20px 22px; margin-bottom: 18px; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 12px 0 16px; }
    .ac-wrap { position: relative; }
    .ac-dropdown {
      position: absolute; top: calc(100% + 4px); left: 0; right: 0; z-index: 40;
      background: var(--bg-card, #FFFFFF); border: 1px solid var(--border-color, #E2DFD7);
      border-radius: 10px; max-height: 220px; overflow-y: auto;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.16); padding: 4px;
    }
    .ac-item {
      width: 100%; text-align: left; border: none; background: transparent;
      padding: 8px 10px; border-radius: 8px; cursor: pointer;
      display: flex; flex-direction: column; gap: 2px; color: var(--text-primary, #161614);
    }
    .ac-item:hover, .ac-item.highlighted { background: var(--bg-hover, #F1EFE9); }
    .ac-title { font-size: 13px; font-weight: 600; }
    .ac-sub { font-size: 11.5px; color: var(--text-muted, #78766E); }
    label { display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; font-weight: 600; color: #3A3934; }
    input { border: 1px solid #E2DFD7; border-radius: 9px; padding: 8px 10px; font-size: 13.5px; outline: none; }
    .tabs { position: relative; display: inline-flex; background: var(--bg-surface, #F4F2ED); padding: 4px; border-radius: 10px; gap: 4px; margin-bottom: 14px; }
    .gliding-pill {
      position: absolute; top: 4px; bottom: 4px; left: 4px;
      border-radius: 8px; background: var(--bg-card, #FFFFFF);
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
      transition: transform 0.28s cubic-bezier(0.34, 1.4, 0.64, 1), width 0.28s cubic-bezier(0.34, 1.4, 0.64, 1);
      z-index: 0; pointer-events: none;
    }
    .tabs button {
      position: relative; z-index: 1;
      border: none; background: transparent !important; padding: 6px 12px; border-radius: 8px;
      font-size: 13px; font-weight: 500; cursor: pointer; color: var(--text-muted, #5C5A52);
      transition: color 0.2s ease;
    }
    .tabs button.active { color: var(--text-primary, #161614); font-weight: 600; }
    .table-wrap { transition: opacity 0.16s ease; }
    .table-wrap.refreshing { opacity: 0.6; }
    .loans-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    .loans-table th { text-align: left; font-size: 12px; color: var(--text-muted, #78766E); padding: 10px 8px; border-bottom: 1px solid var(--border-color, #ECEAE4); }
    .loans-table td { padding: 12px 8px; border-bottom: 1px solid var(--border-color, #F3F1EC); }
    .title { font-weight: 600; }
    .sub { font-size: 12px; color: #78766E; }
    .mono { font-family: ui-monospace, monospace; }
    .actions { display: flex; gap: 8px; align-items: center; }
    .mini-btn { border: 1px solid #E2DFD7; background: #FAF9F6; border-radius: 8px; padding: 5px 10px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .pill { padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
    .pill.open { background: #E9F0FC; color: #2B59B5; }
    .pill.returned { background: #E8F5EC; color: #1E6F43; }
    .alert { padding: 9px 12px; border-radius: 9px; font-size: 13px; margin-bottom: 14px; }
    .alert.error { background: #FCECE8; color: #B42318; }
    .alert.success { background: #E8F5EC; color: #1E6F43; }
    .sk-row { height: 44px; border-radius: 8px; background: #F4F2ED; margin-bottom: 8px; }
    .clickable-row { cursor: pointer; transition: background-color 0.15s ease; }
    .clickable-row:hover { background: var(--bg-hover, #F4F2ED); }
    .fine-badge { color: #B42318; font-weight: 600; font-size: 13px; }
    .fine-badge small { font-weight: 500; color: var(--text-muted, #78766E); }
    .modal-backdrop { position: fixed; inset: 0; background: rgba(16, 20, 18, 0.45); display: flex; align-items: center; justify-content: center; z-index: 60; padding: 20px; }
    .modal-card { background: var(--bg-card, #FFFFFF); border: 1px solid var(--border-color, #ECEAE4); border-radius: 16px; padding: 24px; max-width: 560px; width: 100%; box-shadow: 0 20px 50px rgba(0,0,0,0.18); color: var(--text-primary, #161614); }
    .modal-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 18px; }
    .modal-header h2 { margin: 2px 0 4px; font-size: 20px; }
    .close-btn { border: 1px solid var(--border-color, #E2DFD7); background: var(--bg-surface, #FAF9F6); color: var(--text-primary, #161614); border-radius: 8px; width: 32px; height: 32px; cursor: pointer; font-weight: 700; }
    .detail-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .detail-item { background: var(--bg-surface, #FAF9F6); border: 1px solid var(--border-color, #ECEAE4); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 3px; }
    .detail-label { font-size: 11.5px; color: var(--text-muted, #78766E); font-weight: 600; }
    .detail-value { font-size: 13.5px; font-weight: 600; color: var(--text-primary, #161614); }
    .fine-text { color: #B42318; }
    @media (max-width: 720px) {
      .tabs { display: flex; width: 100%; box-sizing: border-box; justify-content: space-between; }
      .tabs button { flex: 1; padding: 6px 6px; font-size: 12px; white-space: nowrap; text-align: center; }
      .actions { flex-wrap: wrap; }
    }
  `]
})
export class CirculationComponent implements OnInit, AfterViewInit {
  @ViewChildren('tabBtn') tabButtons!: QueryList<ElementRef<HTMLButtonElement>>;

  readonly tabs: { key: 'all' | 'open' | 'overdue' | 'returned'; label: string }[] = [
    { key: 'all', label: 'All borrows' },
    { key: 'open', label: 'Borrowed' },
    { key: 'overdue', label: 'Overdue' },
    { key: 'returned', label: 'Returned' }
  ];

  readonly loading = signal(true);
  readonly refreshing = signal(false);
  readonly showIssue = signal(false);
  readonly tab = signal<'all' | 'open' | 'overdue' | 'returned'>('all');
  readonly pillLeft = signal(0);
  readonly pillWidth = signal(92);
  readonly loans = signal<LoanItem[]>([]);
  readonly selectedLoan = signal<LoanItem | null>(null);
  readonly error = signal<string | null>(null);
  readonly info = signal<string | null>(null);

  readonly members = signal<{ id: string; membershipId: string; firstName: string; lastName: string; email: string }[]>([]);
  readonly books = signal<{ id: string; title: string; author: string; isbn: string }[]>([]);
  readonly memberQuerySig = signal('');
  readonly bookQuerySig = signal('');
  readonly memberDropdownOpen = signal(false);
  readonly bookDropdownOpen = signal(false);
  readonly memberActiveIdx = signal(0);
  readonly bookActiveIdx = signal(0);
  readonly selectedCopyHint = signal<string | null>(null);

  memberQuery = '';
  bookQuery = '';

  readonly filteredMembers = computed(() => {
    const q = this.memberQuerySig().trim().toLowerCase();
    return this.members()
      .filter((m) =>
        !q ||
        `${m.firstName} ${m.lastName}`.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.membershipId.toLowerCase().includes(q)
      )
      .slice(0, 8);
  });

  readonly filteredBooks = computed(() => {
    const q = this.bookQuerySig().trim().toLowerCase();
    return this.books()
      .filter((b) =>
        !q ||
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.isbn.toLowerCase().includes(q)
      )
      .slice(0, 8);
  });

  issueForm = { memberId: '', bookCopyId: '' };

  constructor(private http: HttpClient, public themeService: ThemeService) {}

  ngOnInit(): void {
    this.loadLoans(true);
    this.http.get<{ items: { id: string; membershipId: string; firstName: string; lastName: string; email: string }[] }>('/api/members?page=1&pageSize=100').subscribe({
      next: (res) => this.members.set(res.items),
      error: () => {}
    });
    this.http.get<{ items: { id: string; title: string; author: string; isbn: string }[] }>('/api/books?page=1&pageSize=100').subscribe({
      next: (res) => this.books.set(res.items),
      error: () => {}
    });
  }

  onMemberQueryChange(val: string): void {
    this.memberQuerySig.set(val);
    this.issueForm.memberId = '';
    this.memberActiveIdx.set(0);
    this.memberDropdownOpen.set(true);
  }

  onMemberKeydown(e: KeyboardEvent): void {
    const list = this.filteredMembers();
    if (!this.memberDropdownOpen() || list.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.memberActiveIdx.update((i) => (i + 1) % list.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      this.memberActiveIdx.update((i) => (i - 1 + list.length) % list.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const item = list[this.memberActiveIdx()];
      if (item) this.selectMember(item);
    } else if (e.key === 'Escape') {
      this.memberDropdownOpen.set(false);
    }
  }

  selectMember(m: { id: string; membershipId: string; firstName: string; lastName: string; email: string }): void {
    this.issueForm.memberId = m.id;
    this.memberQuery = `${m.firstName} ${m.lastName} (${m.membershipId})`;
    this.memberQuerySig.set(this.memberQuery);
    this.memberDropdownOpen.set(false);
  }

  onBookQueryChange(val: string): void {
    this.bookQuerySig.set(val);
    this.issueForm.bookCopyId = '';
    this.selectedCopyHint.set(null);
    this.bookActiveIdx.set(0);
    this.bookDropdownOpen.set(true);
  }

  onBookKeydown(e: KeyboardEvent): void {
    const list = this.filteredBooks();
    if (!this.bookDropdownOpen() || list.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.bookActiveIdx.update((i) => (i + 1) % list.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      this.bookActiveIdx.update((i) => (i - 1 + list.length) % list.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const item = list[this.bookActiveIdx()];
      if (item) this.selectBook(item);
    } else if (e.key === 'Escape') {
      this.bookDropdownOpen.set(false);
    }
  }

  selectBook(b: { id: string; title: string; author: string; isbn: string }): void {
    this.bookQuery = `${b.title} — ${b.author}`;
    this.bookQuerySig.set(this.bookQuery);
    this.bookDropdownOpen.set(false);
    this.issueForm.bookCopyId = '';
    this.selectedCopyHint.set('Checking available copies...');

    this.http.get<{ id: string; barcode: string; status: string }[]>(`/api/books/${b.id}/copies`).subscribe({
      next: (copies) => {
        const avail = copies.find((c) => c.status === 'Available');
        if (avail) {
          this.issueForm.bookCopyId = avail.id;
          this.selectedCopyHint.set(`Selected available copy: ${avail.barcode}`);
        } else {
          this.selectedCopyHint.set('No available copies for this book.');
        }
      },
      error: () => this.selectedCopyHint.set('Could not load copies for this book.')
    });
  }

  ngAfterViewInit(): void {
    setTimeout(() => this.updatePillPosition(), 0);
  }

  setTab(next: 'all' | 'open' | 'overdue' | 'returned'): void {
    this.tab.set(next);
    this.updatePillPosition();
    this.loadLoans(false);
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    this.updatePillPosition();
  }

  private updatePillPosition(): void {
    const idx = this.tabs.findIndex((t) => t.key === this.tab());
    const btn = this.tabButtons?.toArray()[idx]?.nativeElement;
    if (btn) {
      this.pillLeft.set(btn.offsetLeft - 4);
      this.pillWidth.set(btn.offsetWidth);
    }
  }

  loadLoans(initial = false): void {
    if (initial) {
      this.loading.set(true);
    } else {
      this.refreshing.set(true);
    }
    this.error.set(null);
    const t = this.tab();
    const url = t === 'overdue'
      ? '/api/loans/overdue?page=1&pageSize=30'
      : t === 'open'
        ? '/api/loans?status=Open&page=1&pageSize=30'
        : t === 'returned'
          ? '/api/loans?status=Returned&page=1&pageSize=30'
          : '/api/loans?page=1&pageSize=30';

    this.http.get<PagedLoans>(url).subscribe({
      next: (res) => {
        this.loans.set(res.items);
        this.loading.set(false);
        this.refreshing.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.refreshing.set(false);
        this.error.set(err?.status === 401 ? 'Sign in to view borrows.' : 'Could not load borrows.');
      }
    });
  }

  issueLoan(): void {
    this.error.set(null);
    this.info.set(null);
    this.http.post<LoanItem>('/api/loans', this.issueForm).subscribe({
      next: () => {
        this.info.set('Book borrowed.');
        this.showIssue.set(false);
        this.issueForm = { memberId: '', bookCopyId: '' };
        this.memberQuery = '';
        this.bookQuery = '';
        this.selectedCopyHint.set(null);
        this.loadLoans();
      },
      error: (err) => this.error.set(err?.error?.detail || 'Could not borrow book.')
    });
  }

  renewLoan(id: string): void {
    this.error.set(null);
    this.http.post<LoanItem>(`/api/loans/${id}/renew`, {}).subscribe({
      next: () => {
        this.info.set('Borrow period renewed.');
        this.loadLoans();
      },
      error: (err) => this.error.set(err?.error?.detail || 'Could not renew borrow.')
    });
  }

  returnLoan(id: string): void {
    this.error.set(null);
    this.http.post<LoanItem>(`/api/loans/${id}/return`, {}).subscribe({
      next: () => {
        this.info.set('Book returned.');
        this.loadLoans();
      },
      error: (err) => this.error.set(err?.error?.detail || 'Could not return book.')
    });
  }
}
