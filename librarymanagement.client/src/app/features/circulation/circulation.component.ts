import { AfterViewInit, Component, ElementRef, HostListener, OnInit, QueryList, ViewChildren, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { HoldButtonComponent } from '../../shared/ui/hold-button.component';
import { MagneticDirective } from '../../shared/ui/magnetic.directive';
import { PillSelectComponent, PillSelectOption } from '../../shared/ui/pill-select.component';
import { ThemeService } from '../../core/services/theme.service';
import { SkeletonComponent } from '../../shared/ui/skeleton.component';
import { LoadingButtonDirective } from '../../shared/ui/loading-button.directive';
import { PaginationComponent, getSavedPageSize } from '../../shared/ui/pagination.component';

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
  imports: [CommonModule, FormsModule, HoldButtonComponent, MagneticDirective, PillSelectComponent, SkeletonComponent, LoadingButtonDirective, PaginationComponent],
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

      <div class="alert error" *ngIf="error()">
        <span>{{ error() }}</span>
        <button type="button" class="mini-btn" style="margin-left:10px;" (click)="loadLoans(true)">{{ themeService.t('Retry', 'पुनः प्रयास करें') }}</button>
      </div>
      <div class="alert success" *ngIf="info()">{{ info() }}</div>

      <form *ngIf="showIssue()" (ngSubmit)="issueLoan()" class="card form-card">
        <h3>{{ themeService.t('Borrow a book copy', 'पुस्तक की प्रति उधार दें') }}</h3>
        <div class="grid-2">
          <div class="form-field">
            <span class="field-label">{{ themeService.t('Member', 'सदस्य') }}</span>
            <app-pill-select
              [options]="memberSelectOptions()"
              [value]="issueForm.memberId"
              (valueChange)="issueForm.memberId = $event"
              [placeholder]="themeService.t('Select a member...', 'सदस्य चुनें...')"
              [fullWidth]="true"
              [fieldStyle]="true"
              [searchable]="true"
              searchPlaceholder="Search member..."
              ariaLabel="Select member" />
          </div>

          <div class="form-field">
            <span class="field-label">{{ themeService.t('Book', 'पुस्तक') }}</span>
            <app-pill-select
              [options]="bookSelectOptions()"
              [value]="selectedBookId"
              (valueChange)="onBookSelect($event)"
              [placeholder]="themeService.t('Choose a book by title or ISBN...', 'शीर्षक या ISBN से पुस्तक चुनें...')"
              [fullWidth]="true"
              [fieldStyle]="true"
              [searchable]="true"
              [searchPlaceholder]="themeService.t('Search title, author, or ISBN...', 'शीर्षक या ISBN खोजें...')"
              ariaLabel="Select book" />
            <div class="sub" style="margin-top:4px; padding-left:4px;" [style.color]="noAvailableCopies() ? '#f87171' : ''" *ngIf="selectedCopyHint()">{{ selectedCopyHint() }}</div>
          </div>

          <label class="form-field">
            <span class="field-label">
              {{ themeService.t('Borrow duration (days)', 'उधार अवधि (दिन)') }}
              <span class="sub" style="font-weight:500;">({{ themeService.t('Default:', 'डिफ़ॉल्ट:') }} {{ defaultLoanDays() }} {{ themeService.t('days', 'दिन') }})</span>
            </span>
            <input type="number" min="1" max="365" [(ngModel)]="issueForm.loanDays" name="loanDays" required />
          </label>
        </div>
        <button type="submit" class="save-btn" [disabled]="!issueForm.memberId || !issueForm.bookCopyId || noAvailableCopies() || !issueForm.loanDays || issueForm.loanDays < 1 || issuingLoan()">{{ issuingLoan() ? 'Borrowing...' : 'Confirm borrow' }}</button>
      </form>

      <div class="card">
        <div class="toolbar">
          <input
            type="search"
            class="search-input"
            [ngModel]="searchQuery()"
            (ngModelChange)="searchQuery.set($event)"
            [placeholder]="themeService.t('Search book title or borrower...', 'पुस्तक का नाम या उधारकर्ता खोजें...')" />
          <button type="button" class="mini-btn sort-btn" (click)="toggleSortOrder()">
            {{ sortOrder() === 'desc' ? themeService.t('Date: Newest first ↓', 'तिथि: नवीनतम पहले ↓') : themeService.t('Date: Oldest first ↑', 'तिथि: सबसे पुराना पहले ↑') }}
          </button>
        </div>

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
            <tr *ngFor="let l of filteredLoans()" class="clickable-row" (click)="selectedLoan.set(l)">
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
                  <button type="button" class="mini-btn" (click)="openRenewModal(l)">Renew</button>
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

        <app-pagination
          *ngIf="!loading() && totalCount() > 0"
          [page]="page()"
          [pageSize]="pageSize()"
          [totalCount]="totalCount()"
          (pageChange)="onPageChange($event)"
          (pageSizeChange)="onPageSizeChange($event)" />

        <ng-template #skel>
          <app-skeleton shape="table" [count]="5" [columns]="7"></app-skeleton>
        </ng-template>
      </div>

      <!-- Renew borrow modal -->
      <div class="modal-backdrop" *ngIf="renewTarget() as rt" >
        <div class="modal-card renew-modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <div>
              <div class="eyebrow"><span class="dot"></span> {{ themeService.t('Renew Borrow', 'उधार नवीनीकरण') }}</div>
              <h2>{{ rt.bookTitle }}</h2>
              <p class="sub">{{ rt.memberName }} · {{ themeService.t('Current due:', 'वर्तमान नियत तिथि:') }} {{ rt.dueOnUtc | date:'mediumDate' }}</p>
            </div>
            <button type="button" class="close-btn" (click)="closeRenewModal()">✕</button>
          </div>
          <div class="alert error" *ngIf="renewError()">{{ renewError() }}</div>
          <form (ngSubmit)="submitRenew()">
            <label class="form-field">
              <span class="field-label">
                {{ themeService.t('Renewal duration (days)', 'नवीनीकरण अवधि (दिन)') }}
                <span class="sub" style="font-weight:500;">({{ themeService.t('Default:', 'डिफ़ॉल्ट:') }} {{ defaultLoanDays() }} {{ themeService.t('days', 'दिन') }})</span>
              </span>
              <input type="number" min="1" max="365" [(ngModel)]="renewDays" name="renewDays" required autofocus />
            </label>
            <div class="renew-actions">
              <button type="button" class="mini-btn" (click)="closeRenewModal()">{{ themeService.t('Cancel', 'रद्द करें') }}</button>
              <button type="submit" class="save-btn" [appLoading]="renewing()" [disabled]="renewing() || !renewDays || renewDays < 1">
                {{ renewing() ? themeService.t('Renewing...', 'नवीनीकरण हो रहा है...') : themeService.t('Confirm renewal', 'नवीनीकरण की पुष्टि करें') }}
              </button>
            </div>
          </form>
        </div>
      </div>

      <div class="modal-backdrop" *ngIf="selectedLoan() as loan">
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
    .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 12px 0 16px; }
    .save-btn:disabled,
    .save-btn:disabled:hover { opacity: 0.4 !important; background: #4a5551 !important; color: rgba(255, 255, 255, 0.6) !important; cursor: not-allowed !important; box-shadow: none !important; transform: none !important; filter: none !important; }
    label, .form-field { display: flex; flex-direction: column; gap: 5px; font-size: 12.5px; font-weight: 600; color: var(--text-primary, #3A3934); min-width: 0; }
    .field-label { padding-left: 4px; }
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
    .modal-card.renew-modal { max-width: 440px; }
    .renew-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 16px; }
    .modal-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 18px; }
    .modal-header h2 { margin: 2px 0 4px; font-size: 20px; }
    .close-btn { border: 1px solid var(--border-color, #E2DFD7); background: var(--bg-surface, #FAF9F6); color: var(--text-primary, #161614); border-radius: 8px; width: 32px; height: 32px; cursor: pointer; font-weight: 700; }
    .detail-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .detail-item { background: var(--bg-surface, #FAF9F6); border: 1px solid var(--border-color, #ECEAE4); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 3px; }
    .detail-label { font-size: 11.5px; color: var(--text-muted, #78766E); font-weight: 600; }
    .detail-value { font-size: 13.5px; font-weight: 600; color: var(--text-primary, #161614); }
    .fine-text { color: #B42318; }
    .toolbar { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 14px; }
    .search-input { flex: 1; min-width: 220px; }
    .sort-btn { white-space: nowrap; }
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
  readonly page = signal(1);
  readonly pageSize = signal(getSavedPageSize(10));
  readonly totalCount = signal(0);
  readonly searchQuery = signal('');
  readonly sortOrder = signal<'desc' | 'asc'>('desc');
  readonly filteredLoans = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const order = this.sortOrder();
    const list = q
      ? this.loans().filter((l) =>
          l.bookTitle.toLowerCase().includes(q) ||
          l.memberName.toLowerCase().includes(q)
        )
      : [...this.loans()];
    return list.sort((a, b) => {
      const da = new Date(a.issuedOnUtc).getTime();
      const db = new Date(b.issuedOnUtc).getTime();
      return order === 'desc' ? db - da : da - db;
    });
  });
  readonly selectedLoan = signal<LoanItem | null>(null);
  readonly error = signal<string | null>(null);
  readonly info = signal<string | null>(null);

  readonly members = signal<{ id: string; membershipId: string; firstName: string; lastName: string; email: string }[]>([]);
  readonly books = signal<{ id: string; title: string; author: string; isbn: string }[]>([]);
  readonly selectedCopyHint = signal<string | null>(null);
  readonly noAvailableCopies = signal(false);
  selectedBookId = '';

  readonly memberSelectOptions = computed<PillSelectOption[]>(() =>
    this.members().map((m) => ({
      value: m.id,
      label: `${m.firstName} ${m.lastName} (${m.membershipId})`
    }))
  );

  readonly bookSelectOptions = computed<PillSelectOption[]>(() =>
    this.books().map((b) => ({
      value: b.id,
      label: `${b.title} — ${b.author} (ISBN ${b.isbn})`
    }))
  );

  readonly defaultLoanDays = signal(14);
  readonly issuingLoan = signal(false);
  readonly renewTarget = signal<LoanItem | null>(null);
  readonly renewing = signal(false);
  readonly renewError = signal<string | null>(null);
  renewDays = 14;

  issueForm = { memberId: '', bookCopyId: '', loanDays: 14 };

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
    this.http.get<{ loanPeriodDays: number }>('/api/circulation/policy').subscribe({
      next: (pol) => {
        if (pol?.loanPeriodDays >= 1) {
          this.defaultLoanDays.set(pol.loanPeriodDays);
          this.issueForm.loanDays = pol.loanPeriodDays;
          this.renewDays = pol.loanPeriodDays;
        }
      },
      error: () => {}
    });
  }

  onBookSelect(bookId: string): void {
    this.selectedBookId = bookId;
    this.issueForm.bookCopyId = '';
    this.noAvailableCopies.set(false);
    if (!bookId) {
      this.selectedCopyHint.set(null);
      return;
    }
    this.selectedCopyHint.set('Checking available copies...');

    this.http.get<{ id: string; barcode: string; status: string }[]>(`/api/books/${bookId}/copies`).subscribe({
      next: (copies) => {
        const avail = copies.find((c) => c.status === 'Available');
        if (avail) {
          this.issueForm.bookCopyId = avail.id;
          this.noAvailableCopies.set(false);
          this.selectedCopyHint.set(`Selected available copy: ${avail.barcode}`);
        } else {
          this.noAvailableCopies.set(true);
          this.selectedCopyHint.set(this.themeService.t('This book is already borrowed (no available copies).', 'यह पुस्तक पहले से उधार ली गई है (कोई प्रति उपलब्ध नहीं है)।'));
        }
      },
      error: () => {
        this.noAvailableCopies.set(true);
        this.selectedCopyHint.set('Could not load copies for this book.');
      }
    });
  }

  ngAfterViewInit(): void {
    setTimeout(() => this.updatePillPosition(), 0);
  }

  toggleSortOrder(): void {
    this.sortOrder.set(this.sortOrder() === 'desc' ? 'asc' : 'desc');
  }

  setTab(next: 'all' | 'open' | 'overdue' | 'returned'): void {
    this.tab.set(next);
    this.page.set(1);
    this.updatePillPosition();
    this.loadLoans(false, 1);
  }

  onPageChange(nextPage: number): void {
    this.page.set(nextPage);
    this.loadLoans(false, nextPage);
  }

  onPageSizeChange(nextSize: number): void {
    this.pageSize.set(nextSize);
    this.page.set(1);
    this.loadLoans(false, 1);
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

  loadLoans(initial = false, targetPage = this.page()): void {
    if (initial) {
      this.loading.set(true);
    } else {
      this.refreshing.set(true);
    }
    this.error.set(null);
    const t = this.tab();
    const ps = this.pageSize();
    const url = t === 'overdue'
      ? `/api/loans/overdue?page=${targetPage}&pageSize=${ps}`
      : t === 'open'
        ? `/api/loans?status=Open&page=${targetPage}&pageSize=${ps}`
        : t === 'returned'
          ? `/api/loans?status=Returned&page=${targetPage}&pageSize=${ps}`
          : `/api/loans?page=${targetPage}&pageSize=${ps}`;

    this.http.get<PagedLoans>(url).subscribe({
      next: (res) => {
        this.loans.set(res.items);
        this.totalCount.set(res.totalCount);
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
    if (!this.issueForm.bookCopyId || this.noAvailableCopies()) return;
    this.error.set(null);
    this.info.set(null);
    this.issuingLoan.set(true);
    this.http.post<LoanItem>('/api/loans', this.issueForm).subscribe({
      next: () => {
        this.issuingLoan.set(false);
        this.info.set('Book borrowed.');
        this.showIssue.set(false);
        this.issueForm = { memberId: '', bookCopyId: '', loanDays: this.defaultLoanDays() };
        this.selectedBookId = '';
        this.selectedCopyHint.set(null);
        this.loadLoans();
      },
      error: (err) => {
        this.issuingLoan.set(false);
        this.error.set(err?.error?.detail || 'Could not borrow book.');
      }
    });
  }

  openRenewModal(loan: LoanItem): void {
    this.renewError.set(null);
    this.renewDays = this.defaultLoanDays();
    this.renewTarget.set(loan);
  }

  closeRenewModal(): void {
    this.renewTarget.set(null);
    this.renewError.set(null);
  }

  submitRenew(): void {
    const rt = this.renewTarget();
    if (!rt || !this.renewDays || this.renewDays < 1) return;
    this.renewing.set(true);
    this.renewError.set(null);
    this.http.post<LoanItem>(`/api/loans/${rt.id}/renew`, { renewalDays: this.renewDays }).subscribe({
      next: () => {
        this.renewing.set(false);
        this.renewTarget.set(null);
        this.info.set(this.themeService.t('Borrow period renewed.', 'उधार अवधि नवीनीकृत की गई।'));
        this.loadLoans();
      },
      error: (err) => {
        this.renewing.set(false);
        this.renewError.set(err?.error?.detail || err?.error?.error || 'Could not renew borrow.');
      }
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
