import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../core/services/auth.service';
import { HoldButtonComponent } from '../../shared/ui/hold-button.component';
import { MagneticDirective } from '../../shared/ui/magnetic.directive';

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
  imports: [CommonModule, FormsModule, HoldButtonComponent, MagneticDirective],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <div class="eyebrow"><span class="dot"></span> Queue</div>
          <h1>Holds &amp; reservations</h1>
          <p class="subtitle">Place holds by book title or ISBN, track pickup windows, and manage queues.</p>
        </div>
        <button type="button" appMagnetic class="add-btn" (click)="togglePlaceForm()">
          {{ showPlace() ? 'Close' : '+ Place hold' }}
        </button>
      </div>

      <div class="alert error" *ngIf="error()">{{ error() }}</div>
      <div class="alert success" *ngIf="info()">{{ info() }}</div>

      <form *ngIf="showPlace()" (ngSubmit)="placeHold()" class="card form-card">
        <h3>Place a hold</h3>
        <div class="grid-2">
          <label>
            <span>Select book</span>
            <select [(ngModel)]="selectedBookId" name="bid" required>
              <option value="">Choose a book by title or ISBN...</option>
              <option *ngFor="let b of books()" [value]="b.id">
                {{ b.title }} — {{ b.author }} (ISBN {{ b.isbn }})
              </option>
            </select>
          </label>

          <label *ngIf="authService.hasPermission('holds.manage')">
            <span>Member</span>
            <select [(ngModel)]="selectedMemberId" name="mid">
              <option value="">Select a member...</option>
              <option *ngFor="let m of members()" [value]="m.id">
                {{ m.firstName }} {{ m.lastName }} ({{ m.membershipId }})
              </option>
            </select>
          </label>
        </div>

        <button type="submit" class="save-btn" [disabled]="!selectedBookId">Confirm hold</button>
      </form>

      <div class="card">
        <h3 class="section-title">{{ authService.hasPermission('holds.manage') ? 'Active & past holds' : 'Your hold status' }}</h3>
        <ng-container *ngIf="!loading(); else skel">
          <div class="empty-state" *ngIf="visibleHolds().length === 0">
            {{ authService.hasPermission('holds.manage')
              ? 'No holds found.'
              : 'You have no active holds right now. Click "+ Place hold" or choose a book below to place one.' }}
          </div>
          <table class="holds-table" *ngIf="visibleHolds().length > 0">
            <thead>
              <tr>
                <th>Book</th>
                <th *ngIf="authService.hasPermission('holds.manage')">Member</th>
                <th>Placed</th>
                <th>Assigned Copy</th>
                <th>Expires</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let h of visibleHolds()">
                <td class="title">{{ h.bookTitle }}</td>
                <td *ngIf="authService.hasPermission('holds.manage')">{{ h.memberName }}</td>
                <td>{{ h.placedOnUtc | date:'mediumDate' }}</td>
                <td class="mono">{{ h.assignedBarcode || '—' }}</td>
                <td>{{ h.expiresOnUtc ? (h.expiresOnUtc | date:'mediumDate') : '—' }}</td>
                <td><span class="pill" [ngClass]="h.status.toLowerCase()">• {{ h.status }}</span></td>
                <td class="actions">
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
          <div class="sk-row" *ngFor="let r of [1,2,3]"></div>
        </ng-template>
      </div>

      <div class="card">
        <div class="catalog-head">
          <h3 class="section-title">All library books ({{ filteredBooks().length }})</h3>
          <input class="inline-search" [(ngModel)]="bookFilter" placeholder="Filter by title or ISBN..." />
        </div>
        <table class="holds-table">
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
            <tr *ngFor="let b of filteredBooks()">
              <td class="title">{{ b.title }}</td>
              <td>{{ b.author }}</td>
              <td class="mono">{{ b.isbn }}</td>
              <td>{{ b.category }}</td>
              <td class="actions">
                <button type="button" class="mini-btn" (click)="quickSelectBook(b.id)">Place hold</button>
              </td>
            </tr>
          </tbody>
        </table>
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
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 12px 0; }
    .book-select-label { margin-bottom: 14px; }
    label { display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; font-weight: 600; color: #3A3934; }
    input, select { border: 1px solid #E2DFD7; border-radius: 9px; padding: 8px 10px; font-size: 13.5px; outline: none; background: #FFFFFF; }
    .holds-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    .holds-table th { text-align: left; font-size: 12px; color: #78766E; padding: 10px 8px; border-bottom: 1px solid #ECEAE4; }
    .holds-table td { padding: 12px 8px; border-bottom: 1px solid #F3F1EC; }
    .title { font-weight: 600; }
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
  `]
})
export class HoldsComponent implements OnInit {
  readonly loading = signal(true);
  readonly showPlace = signal(false);
  readonly holds = signal<HoldItem[]>([]);
  readonly books = signal<BookOption[]>([]);
  readonly members = signal<MemberOption[]>([]);
  readonly error = signal<string | null>(null);
  readonly info = signal<string | null>(null);

  bookFilter = '';
  selectedBookId = '';
  selectedMemberId = '';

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

  constructor(private http: HttpClient, public authService: AuthService) {}

  ngOnInit(): void {
    this.loadHolds();
    this.loadCatalogBooks();
    if (this.authService.hasPermission('holds.manage')) {
      this.loadMembers();
    }
  }

  togglePlaceForm(): void {
    this.showPlace.set(!this.showPlace());
  }

  quickSelectBook(bookId: string): void {
    this.selectedBookId = bookId;
    this.showPlace.set(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
      next: (res) => this.books.set(res.items),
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

    this.http.post<HoldItem>('/api/holds', payload).subscribe({
      next: () => {
        this.info.set('Hold placed.');
        this.showPlace.set(false);
        this.selectedBookId = '';
        this.loadHolds();
      },
      error: (err) => this.error.set(err?.error?.detail || 'Could not place hold.')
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
