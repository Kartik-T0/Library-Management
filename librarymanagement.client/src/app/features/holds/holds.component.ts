import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { forkJoin } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { HoldButtonComponent } from '../../shared/ui/hold-button.component';
import { MagneticDirective } from '../../shared/ui/magnetic.directive';
import { PillSelectComponent, PillSelectOption } from '../../shared/ui/pill-select.component';
import { SkeletonComponent } from '../../shared/ui/skeleton.component';
import { LoadingButtonDirective } from '../../shared/ui/loading-button.directive';
import { PaginationComponent, getSavedPageSize } from '../../shared/ui/pagination.component';

interface HoldItem {
  id: string;
  bookId: string;
  bookTitle: string;
  memberId: string;
  memberName: string;
  placedOnUtc: string;
  status: string;
  queuePosition: number | null;
  assignedBarcode: string | null;
  expiresOnUtc: string | null;
}

interface BookOption {
  id: string;
  title: string;
  author: string;
  isbn: string;
  category: string;
  availableCopies?: number;
  totalCopies?: number;
}

interface MemberOption {
  id: string;
  membershipId: string;
  firstName: string;
  lastName: string;
  email: string;
}

@Component({
  selector: 'app-holds',
  standalone: true,
  imports: [CommonModule, FormsModule, HoldButtonComponent, MagneticDirective, PillSelectComponent, SkeletonComponent, LoadingButtonDirective, PaginationComponent],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <div class="eyebrow"><span class="dot"></span> {{ themeService.t('Queue', 'कतार') }}</div>
          <h1>{{ authService.hasPermission('holds.manage') ? themeService.t('Holds & reservations', 'आरक्षण और होल्ड') : themeService.t('Your holds', 'आपके आरक्षण') }}</h1>
          <p class="subtitle">{{ authService.hasPermission('holds.manage') ? themeService.t('Place holds by book title or ISBN, track pickup windows, and manage queues.', 'शीर्षक या ISBN से आरक्षण करें और पिकअप समय ट्रैक करें।') : themeService.t('Books you have reserved. We will keep a copy aside for you as soon as one is available.', 'आपके द्वारा आरक्षित पुस्तकें। प्रति उपलब्ध होते ही हम आपके लिए रख देंगे।') }}</p>
        </div>
        <button type="button" appMagnetic class="add-btn" (click)="togglePlaceForm()">
          {{ showPlace() ? themeService.t('Close', 'बंद करें') : themeService.t('+ Place hold', '+ आरक्षण करें') }}
        </button>
      </div>

      <div class="alert error" *ngIf="error()">
        <span>{{ error() }}</span>
        <button type="button" class="mini-btn" style="margin-left:10px;" (click)="loadHolds()">{{ themeService.t('Retry', 'पुनः प्रयास करें') }}</button>
      </div>
      <div class="alert success" *ngIf="info()">{{ info() }}</div>

      <form *ngIf="showPlace()" (ngSubmit)="placeHold()" class="card form-card">
        <h3>{{ themeService.t('Place a hold', 'आरक्षण करें') }}</h3>
        <div class="grid-2">
          <div class="form-field">
            <span class="field-label">{{ themeService.t('Select book', 'पुस्तक चुनें') }}</span>
            <app-pill-select
              [options]="bookSelectOptions()"
              [value]="selectedBookId"
              (valueChange)="selectedBookId = $event"
              [placeholder]="themeService.t('Choose a book by title or ISBN...', 'शीर्षक या ISBN से पुस्तक चुनें...')"
              [fullWidth]="true"
              [fieldStyle]="true"
              [searchable]="true"
              [searchPlaceholder]="themeService.t('Search title, author, or ISBN...', 'शीर्षक या ISBN खोजें...')"
              ariaLabel="Select book" />
          </div>

          <div class="form-field" *ngIf="authService.hasPermission('holds.manage')">
            <span class="field-label">{{ themeService.t('Member', 'सदस्य') }}</span>
            <app-pill-select
              [options]="memberSelectOptions()"
              [value]="selectedMemberId"
              (valueChange)="selectedMemberId = $event"
              [placeholder]="themeService.t('Select a member...', 'सदस्य चुनें...')"
              [fullWidth]="true"
              [fieldStyle]="true"
              [searchable]="true"
              [clearable]="true"
              searchPlaceholder="Search member..."
              ariaLabel="Select member" />
          </div>
        </div>

        <button type="submit" class="save-btn" [appLoading]="placingHold()" [disabled]="!selectedBookId">Confirm hold</button>
      </form>

      <div class="card">
        <h3 class="section-title">{{ authService.hasPermission('holds.manage') ? themeService.t('Active & past holds', 'सक्रिय और पिछले आरक्षण') : themeService.t('Your hold status', 'आपके आरक्षण की स्थिति') }}</h3>
        <ng-container *ngIf="!loading(); else skel">
          <div class="empty-state" *ngIf="visibleHolds().length === 0">
            {{ authService.hasPermission('holds.manage')
              ? themeService.t('No holds found.', 'कोई आरक्षण नहीं मिला।')
              : themeService.t('You have no active holds right now. Click "+ Place hold" or choose a book below to place one.', 'अभी कोई सक्रिय आरक्षण नहीं है।') }}
          </div>
          <table class="holds-table resp-table" *ngIf="visibleHolds().length > 0">
            <thead>
              <tr>
                <th>{{ themeService.t('Book', 'पुस्तक') }}</th>
                <th *ngIf="authService.hasPermission('holds.manage')">{{ themeService.t('Member', 'सदस्य') }}</th>
                <th>{{ themeService.t('Placed', 'तिथि') }}</th>
                <th>{{ themeService.t('Assigned Copy', 'आवंटित प्रति') }}</th>
                <th>{{ themeService.t('Expires', 'समाप्ति') }}</th>
                <th>{{ themeService.t('Status', 'स्थिति') }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let h of visibleHolds()">
                <td data-label="Book" class="title">{{ h.bookTitle }}</td>
                <td data-label="Member" *ngIf="authService.hasPermission('holds.manage')">{{ h.memberName }}</td>
                <td data-label="Placed">{{ h.placedOnUtc | date:'mediumDate' }}</td>
                <td data-label="Assigned copy" class="mono">{{ h.assignedBarcode || '—' }}</td>
                <td data-label="Expires">{{ h.expiresOnUtc ? (h.expiresOnUtc | date:'mediumDate') : '—' }}</td>
                <td data-label="Status">
                  <span class="pill" [ngClass]="h.status.toLowerCase()">• {{ h.status }}</span>
                  <div class="sub" *ngIf="!authService.hasPermission('holds.manage')">{{ holdNote(h) }}</div>
                </td>
                <td class="actions" [class.empty-actions]="h.status !== 'Waiting' && h.status !== 'ReadyForPickup'">
                  <app-hold-button
                    *ngIf="h.status === 'Waiting' || h.status === 'ReadyForPickup'"
                    label="Hold to cancel"
                    confirmedLabel="✓ Cancelled"
                    (confirmedAction)="cancelHold(h.id)" />
                </td>
              </tr>
            </tbody>
          </table>
        </ng-container>

        <ng-template #skel>
          <app-skeleton shape="table" [count]="4" [columns]="5"></app-skeleton>
        </ng-template>
      </div>

      <div class="card">
        <div class="catalog-head">
          <h3 class="section-title">{{ authService.hasPermission('holds.manage') ? themeService.t('All library books', 'सभी पुस्तकालय पुस्तकें') : themeService.t('Browse books you can reserve', 'आरक्षित करने योग्य पुस्तकें') }} ({{ filteredBooks().length }})</h3>
          <input class="inline-search" [(ngModel)]="bookFilter" [placeholder]="themeService.t('Filter by title or ISBN...', 'शीर्षक या ISBN से फ़िल्टर करें...')" />
        </div>
        <table class="holds-table resp-table">
          <thead>
            <tr>
              <th>Title</th>
              <th>Author</th>
              <th>ISBN</th>
              <th>Category</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let b of pagedBooks()">
              <td data-label="Title" class="title">{{ b.title }}</td>
              <td data-label="Author">{{ b.author }}</td>
              <td data-label="ISBN" class="mono">{{ b.isbn }}</td>
              <td data-label="Category">{{ b.category }}</td>
              <td class="actions">
                <button type="button" class="mini-btn" (click)="quickSelectBook(b.id)">Place hold</button>
              </td>
            </tr>
          </tbody>
        </table>
        <app-pagination
          *ngIf="filteredBooks().length > 0"
          [page]="booksPage()"
          [pageSize]="booksPageSize()"
          [totalCount]="filteredBooks().length"
          (pageChange)="booksPage.set($event)"
          (pageSizeChange)="onBooksPageSizeChange($event)" />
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
    .save-btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .card { background: #FFFFFF; border: 1px solid #ECEAE4; border-radius: 14px; padding: 20px 22px; margin-bottom: 18px; }
    .section-title { margin: 0 0 12px; font-size: 16px; color: #161614; }
    .catalog-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
    .inline-search { border: 1px solid #E2DFD7; border-radius: 9px; padding: 6px 10px; font-size: 13px; width: 240px; outline: none; }
    .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 12px 0; }
    .book-select-label { margin-bottom: 14px; }
    label, .form-field { display: flex; flex-direction: column; gap: 5px; font-size: 12.5px; font-weight: 600; color: var(--text-primary, #3A3934); min-width: 0; }
    .field-label { padding-left: 4px; }
    input, select { border: 1px solid #E2DFD7; border-radius: 9px; padding: 8px 10px; font-size: 13.5px; outline: none; background: #FFFFFF; }
    .holds-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    .holds-table th { text-align: left; font-size: 12px; color: #78766E; padding: 10px 8px; border-bottom: 1px solid #ECEAE4; }
    .holds-table td { padding: 12px 8px; border-bottom: 1px solid #F3F1EC; }
    .title { font-weight: 600; }
    .sub { font-size: 12px; color: #78766E; margin-top: 4px; }
    .mono { font-family: ui-monospace, monospace; font-size: 12.5px; }
    .actions { text-align: right; }
    .mini-btn { border: 1px solid #E2DFD7; background: #FAF9F6; border-radius: 8px; padding: 5px 10px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .mini-btn:hover { background: #E9F5E3; border-color: #C5E0B4; }
    .pill { padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
    .pill.waiting { background: #FDF1E6; color: #B45309; }
    .pill.readyforpickup { background: #E8F5EC; color: #1E6F43; }
    .pill.fulfilled { background: #E9F0FC; color: #2B59B5; }
    .pill.cancelled, .pill.expired { background: #FCECE8; color: #C24124; }
    .alert { padding: 9px 12px; border-radius: 9px; font-size: 13px; margin-bottom: 14px; }
    .alert.error { background: #FCECE8; color: #B42318; }
    .alert.success { background: #E8F5EC; color: #1E6F43; }
    .sk-row { height: 44px; border-radius: 8px; background: #F4F2ED; margin-bottom: 8px; }
    .empty-state { padding: 18px 14px; text-align: center; color: #6E6C64; font-size: 13.5px; background: #FAF9F6; border: 1px dashed #E2DFD7; border-radius: 10px; }
    @media (max-width: 720px) {
      .catalog-head { flex-direction: column; align-items: stretch; gap: 10px; }
      .inline-search { width: 100%; box-sizing: border-box; }
    }
  `]
})
export class HoldsComponent implements OnInit {
  readonly loading = signal(true);
  readonly placingHold = signal(false);
  readonly showPlace = signal(false);
  readonly holds = signal<HoldItem[]>([]);
  readonly booksPage = signal(1);
  readonly booksPageSize = signal(getSavedPageSize(10));
  readonly pagedBooks = computed(() => {
    const start = (this.booksPage() - 1) * this.booksPageSize();
    return this.filteredBooks().slice(start, start + this.booksPageSize());
  });
  readonly books = signal<BookOption[]>([]);
  readonly members = signal<MemberOption[]>([]);
  readonly error = signal<string | null>(null);
  readonly info = signal<string | null>(null);

  bookFilter = '';
  selectedBookId = '';
  selectedMemberId = '';

  readonly bookSelectOptions = computed<PillSelectOption[]>(() =>
    this.books().map(b => ({
      value: b.id,
      label: `${b.title} — ${b.author} (ISBN ${b.isbn})`
    }))
  );

  readonly memberSelectOptions = computed<PillSelectOption[]>(() =>
    this.members().map(m => ({
      value: m.id,
      label: `${m.firstName} ${m.lastName} (${m.membershipId})`
    }))
  );

  readonly visibleHolds = computed(() => {
    if (this.authService.hasPermission('holds.manage')) {
      return this.holds();
    }
    return this.holds().filter((h) => h.status === 'Waiting' || h.status === 'ReadyForPickup');
  });

  readonly filteredBooks = computed(() => {
    const q = this.bookFilter.trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    return this.books().filter((b) =>
      !q ||
      b.title.toLowerCase().includes(q) ||
      b.author.toLowerCase().includes(q) ||
      (digits.length > 0 && b.isbn.includes(digits))
    );
  });

  constructor(private http: HttpClient, public authService: AuthService, public themeService: ThemeService) {}

  ngOnInit(): void {
    this.loadHolds();
    this.loadCatalogBooks();
    if (this.authService.hasPermission('holds.manage')) {
      this.loadMembers();
    }
  }

  holdNote(h: HoldItem): string {
    if (h.status === 'Waiting') {
      return h.queuePosition ? `You are #${h.queuePosition} in the queue for this book.` : 'You are in the queue for this book.';
    }
    if (h.status === 'ReadyForPickup') {
      const copy = h.assignedBarcode ? ` (copy ${h.assignedBarcode})` : '';
      const by = h.expiresOnUtc ? ` — please pick it up by ${new Date(h.expiresOnUtc).toLocaleDateString()}` : '';
      return `A copy is waiting for you${copy}${by}.`;
    }
    if (h.status === 'Fulfilled') return 'You borrowed this book.';
    if (h.status === 'Expired') return 'This hold expired before pickup.';
    if (h.status === 'Cancelled') return 'You cancelled this hold.';
    return '';
  }

  togglePlaceForm(): void {
    this.showPlace.set(!this.showPlace());
  }

  quickSelectBook(bookId: string): void {
    this.selectedBookId = bookId;
    this.showPlace.set(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  onBooksPageSizeChange(nextSize: number): void {
    this.booksPageSize.set(nextSize);
    this.booksPage.set(1);
  }

  loadHolds(): void {
    this.loading.set(true);
    this.http.get<{ items: HoldItem[] }>('/api/holds?page=1&pageSize=50').subscribe({
      next: (res) => {
        this.holds.set(res.items);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.error.set('Could not load holds.');
      }
    });
  }

  loadCatalogBooks(): void {
    this.http.get<{ items: BookOption[] }>('/api/books?page=1&pageSize=100').subscribe({
      next: (res) => {
        if (res.items.length === 0) {
          this.books.set([]);
          return;
        }
        forkJoin(
          res.items.map((b) => this.http.get<BookOption>(`/api/books/${b.id}`))
        ).subscribe({
          next: (details) => {
            // Only show books that are currently borrowed (all copies out, 0 available)
            const holdable = details.filter(
              (b) => (b.totalCopies ?? 0) > 0 && (b.availableCopies ?? 0) === 0
            );
            this.books.set(holdable);
          },
          error: () => {}
        });
      },
      error: () => {}
    });
  }

  loadMembers(): void {
    this.http.get<{ items: MemberOption[] }>('/api/members?page=1&pageSize=100').subscribe({
      next: (res) => this.members.set(res.items),
      error: () => {}
    });
  }

  placeHold(): void {
    if (!this.selectedBookId) return;
    this.error.set(null);
    this.info.set(null);

    const payload: Record<string, string> = { bookId: this.selectedBookId };
    if (this.selectedMemberId) payload['memberId'] = this.selectedMemberId;

    this.placingHold.set(true);
    this.http.post<HoldItem>('/api/holds', payload).subscribe({
      next: () => {
        this.placingHold.set(false);
        this.info.set('Hold placed.');
        this.showPlace.set(false);
        this.selectedBookId = '';
        this.selectedMemberId = '';
        this.loadHolds();
      },
      error: (err) => {
        this.placingHold.set(false);
        this.error.set(err?.error?.detail || 'Could not place hold.');
      }
    });
  }

  cancelHold(id: string): void {
    this.error.set(null);
    this.http.delete<HoldItem>(`/api/holds/${id}`).subscribe({
      next: () => {
        this.info.set('Hold cancelled.');
        this.loadHolds();
      },
      error: (err) => this.error.set(err?.error?.detail || 'Could not cancel hold.')
    });
  }
}
