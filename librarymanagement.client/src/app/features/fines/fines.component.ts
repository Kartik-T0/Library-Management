import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { MagneticDirective } from '../../shared/ui/magnetic.directive';
import { PillSelectComponent, PillSelectOption } from '../../shared/ui/pill-select.component';
import { SkeletonComponent } from '../../shared/ui/skeleton.component';
import { LoadingButtonDirective } from '../../shared/ui/loading-button.directive';
import { PaginationComponent, getSavedPageSize } from '../../shared/ui/pagination.component';

interface FineItem {
  id: string;
  memberId: string;
  memberName: string;
  amount: number;
  paidAmount: number;
  balanceRemaining: number;
  currency: string;
  reason: string;
  status: string;
  notes: string | null;
  waiverReason: string | null;
  createdOnUtc: string;
}

interface MemberOption {
  id: string;
  membershipId: string;
  firstName: string;
  lastName: string;
}

@Component({
  selector: 'app-fines',
  standalone: true,
  imports: [CommonModule, FormsModule, MagneticDirective, PillSelectComponent, SkeletonComponent, LoadingButtonDirective, PaginationComponent],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <div class="eyebrow"><span class="dot"></span> {{ themeService.t('Billing', 'बिलिंग') }}</div>
          <h1>{{ authService.hasPermission('fines.manage') ? themeService.t('Fines & payments', 'जुर्माना और भुगतान') : themeService.t('Your fines', 'आपका जुर्माना') }}</h1>
          <p class="subtitle">
            {{ authService.hasPermission('fines.manage')
              ? themeService.t('Track overdue charges, record desk cash payments, and manage waivers (INR).', 'बकाया शुल्क, नकद भुगतान और छूट (INR) प्रबंधित करें।')
              : themeService.t('Here is what you owe the library, why you were charged, and what you have already paid (INR).', 'आप पर लाइब्रेरी का कितना बकाया है, कारण क्या है और आपने कितना भुगतान किया है (INR)।') }}
          </p>
        </div>
        <button *ngIf="authService.hasPermission('fines.manage')" type="button" appMagnetic class="add-btn" (click)="showAdd.set(!showAdd())">
          {{ showAdd() ? themeService.t('Close', 'बंद करें') : themeService.t('+ Charge fine', '+ जुर्माना लगाएं') }}
        </button>
      </div>

      <div class="alert error" *ngIf="error()">
        <span>{{ error() }}</span>
        <button type="button" class="mini-btn" style="margin-left:10px;" (click)="loadFines()">{{ themeService.t('Retry', 'पुनः प्रयास करें') }}</button>
      </div>
      <div class="alert success" *ngIf="info()">{{ info() }}</div>

      <div class="card my-summary" *ngIf="!authService.hasPermission('fines.manage') && !loading()">
        <div *ngIf="totalOwed() > 0; else allClear">
          {{ themeService.t('You currently owe', 'आप पर अभी बकाया है') }} <strong>₹{{ totalOwed() | number:'1.2-2' }}</strong>
          {{ themeService.t('across', 'कुल') }} {{ unpaidCount() }} {{ themeService.t('unpaid fine(s). Please clear it at the library desk.', 'अवैतनिक जुर्माने। कृपया लाइब्रेरी डेस्क पर भुगतान करें।') }}
        </div>
        <ng-template #allClear>
          {{ themeService.t('You have no pending fines. Thanks for returning your books on time!', 'आपका कोई जुर्माना बकाया नहीं है। समय पर पुस्तकें लौटाने के लिए धन्यवाद!') }}
        </ng-template>
      </div>

      <form *ngIf="showAdd() && authService.hasPermission('fines.manage')" (ngSubmit)="createFine()" class="card form-card">
        <h3>Record lost or damaged fine</h3>
        <div class="grid-2">
          <div class="form-field">
            <span class="field-label">Member</span>
            <app-pill-select
              [options]="memberSelectOptions()"
              [value]="newFine.memberId"
              (valueChange)="newFine.memberId = $event"
              placeholder="Select member..."
              [fullWidth]="true"
              [fieldStyle]="true"
              [searchable]="true"
              searchPlaceholder="Search member..."
              ariaLabel="Select member" />
          </div>
          <div class="form-field">
            <span class="field-label">Reason</span>
            <app-pill-select
              [options]="reasonSelectOptions"
              [value]="newFine.type"
              (valueChange)="newFine.type = $event"
              placeholder="Select reason..."
              [fullWidth]="true"
              [fieldStyle]="true"
              [searchable]="true"
              searchPlaceholder="Search reason..."
              ariaLabel="Select fine reason" />
          </div>
          <label>
            <span>Amount (INR)</span>
            <input type="number" min="1" step="0.01" [(ngModel)]="newFine.amount" name="amt" required />
          </label>
          <label>
            <span>Notes</span>
            <input [(ngModel)]="newFine.notes" name="notes" placeholder="Replacement / damage details" />
          </label>
        </div>
        <button type="submit" class="save-btn" [appLoading]="creatingFine()" [disabled]="!newFine.memberId || !newFine.type">Record fine</button>
      </form>

      <div class="card">
        <div class="toolbar">
          <input
            type="search"
            class="search-input"
            [ngModel]="searchQuery()"
            (ngModelChange)="searchQuery.set($event)"
            [placeholder]="themeService.t('Search by member name...', 'सदस्य के नाम से खोजें...')" />
          <app-pill-select
            [options]="reasonFilterOptions"
            [value]="reasonFilter()"
            (valueChange)="reasonFilter.set($any($event))"
            ariaLabel="Filter by fine reason" />
        </div>
        <ng-container *ngIf="!loading(); else skel">
          <div class="empty-state" *ngIf="fines().length === 0">
            {{ authService.hasPermission('fines.manage') ? themeService.t('There are no fines recorded.', 'कोई जुर्माना दर्ज नहीं है।') : themeService.t('There is no fine on your account.', 'आपके खाते पर कोई जुर्माना नहीं है।') }}
          </div>
          <table class="fines-table resp-table" *ngIf="fines().length > 0">
            <thead>
              <tr>
                <th *ngIf="authService.hasPermission('fines.manage')">{{ themeService.t('Member', 'सदस्य') }}</th>
                <th *ngIf="!authService.hasPermission('fines.manage')">{{ themeService.t('Details', 'विवरण') }}</th>
                <th>{{ themeService.t('Reason', 'कारण') }}</th>
                <th>{{ themeService.t('Total', 'कुल') }}</th>
                <th>{{ themeService.t('Paid', 'भुगतान') }}</th>
                <th>{{ themeService.t('Balance', 'शेष') }}</th>
                <th>{{ themeService.t('Status', 'स्थिति') }}</th>
                <th class="actions-head" *ngIf="authService.hasPermission('fines.manage')">{{ themeService.t('Actions', 'कार्रवाई') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let f of filteredFines()">
                <td [attr.data-label]="authService.hasPermission('fines.manage') ? 'Member' : 'Details'">
                  <div>
                    <div class="name" *ngIf="authService.hasPermission('fines.manage')">{{ f.memberName }}</div>
                    <div class="name" *ngIf="!authService.hasPermission('fines.manage')">{{ f.reason }}</div>
                    <div class="sub" *ngIf="!authService.hasPermission('fines.manage')">{{ myFineSentence(f) }}</div>
                    <div class="sub" *ngIf="f.notes">{{ f.notes }}</div>
                    <div class="sub" *ngIf="f.waiverReason">Waiver: {{ f.waiverReason }}</div>
                  </div>
                </td>
                <td data-label="Reason">{{ f.reason }}</td>
                <td data-label="Total">₹{{ f.amount | number:'1.2-2' }}</td>
                <td data-label="Paid">₹{{ f.paidAmount | number:'1.2-2' }}</td>
                <td data-label="Balance" class="bold">₹{{ f.balanceRemaining | number:'1.2-2' }}</td>
                <td data-label="Status"><span class="pill" [ngClass]="f.status.toLowerCase()">• {{ f.status }}</span></td>
                <td class="actions-cell" *ngIf="authService.hasPermission('fines.manage')" [class.empty-actions]="f.status !== 'Unpaid' && f.status !== 'PartiallyPaid'">
                  <div class="actions" *ngIf="f.status === 'Unpaid' || f.status === 'PartiallyPaid'; else noActions">
                    <button type="button" class="mini-btn" (click)="payFine(f)">Pay</button>
                    <button type="button" class="mini-btn warn" (click)="waiveFine(f)">Waive</button>
                  </div>
                  <ng-template #noActions><span class="sub">—</span></ng-template>
                </td>
              </tr>
            </tbody>
          </table>
        </ng-container>

        <app-pagination
          *ngIf="!loading() && totalCount() > 0"
          [page]="page()"
          [pageSize]="pageSize()"
          [totalCount]="totalCount()"
          (pageChange)="onPageChange($event)"
          (pageSizeChange)="onPageSizeChange($event)" />

        <ng-template #skel>
          <app-skeleton shape="table" [count]="4" [columns]="6"></app-skeleton>
        </ng-template>
      </div>

      <!-- Record cash payment modal -->
      <div class="modal-backdrop" *ngIf="payingFine() as pf" (click)="closePayModal()">
        <div class="modal-card action-modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <div>
              <div class="eyebrow"><span class="dot"></span> {{ themeService.t('Cash Payment', 'नकद भुगतान') }}</div>
              <h2>{{ pf.memberName }}</h2>
              <p class="sub">{{ pf.reason }} · {{ themeService.t('Balance:', 'शेष:') }} ₹{{ pf.balanceRemaining | number:'1.2-2' }}</p>
            </div>
            <button type="button" class="close-btn" (click)="closePayModal()">✕</button>
          </div>
          <div class="alert error" *ngIf="modalError()">{{ modalError() }}</div>
          <form (ngSubmit)="submitPayment()">
            <label>
              <span class="field-label">{{ themeService.t('Payment amount (INR)', 'भुगतान राशि (INR)') }} *</span>
              <input
                type="number"
                min="0.01"
                [max]="pf.balanceRemaining"
                step="0.01"
                [(ngModel)]="paymentAmount"
                name="payAmt"
                required
                autofocus />
            </label>
            <div class="modal-actions">
              <button type="button" class="mini-btn" (click)="closePayModal()">{{ themeService.t('Cancel', 'रद्द करें') }}</button>
              <button type="submit" class="save-btn" [appLoading]="submittingModal()" [disabled]="submittingModal() || !paymentAmount || paymentAmount <= 0 || paymentAmount > pf.balanceRemaining">
                {{ submittingModal() ? themeService.t('Recording...', 'दर्ज हो रहा है...') : themeService.t('Record payment', 'भुगतान दर्ज करें') }}
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- Waive fine modal -->
      <div class="modal-backdrop" *ngIf="waivingFine() as wf" (click)="closeWaiveModal()">
        <div class="modal-card action-modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <div>
              <div class="eyebrow"><span class="dot"></span> {{ themeService.t('Waive Fine', 'जुर्माना माफ़ करें') }}</div>
              <h2>{{ wf.memberName }}</h2>
              <p class="sub">{{ wf.reason }} · {{ themeService.t('Balance:', 'शेष:') }} ₹{{ wf.balanceRemaining | number:'1.2-2' }}</p>
            </div>
            <button type="button" class="close-btn" (click)="closeWaiveModal()">✕</button>
          </div>
          <div class="alert error" *ngIf="modalError()">{{ modalError() }}</div>
          <form (ngSubmit)="submitWaive()">
            <label>
              <span class="field-label">{{ themeService.t('Waiver reason', 'माफ़ी का कारण') }} *</span>
              <textarea
                [(ngModel)]="waiverReason"
                name="waiveReason"
                rows="3"
                required
                minlength="3"
                [placeholder]="themeService.t('Enter reason for waiving this fine (min 3 characters)...', 'जुर्माना माफ़ करने का कारण दर्ज करें...')"
                autofocus></textarea>
            </label>
            <div class="modal-actions">
              <button type="button" class="mini-btn" (click)="closeWaiveModal()">{{ themeService.t('Cancel', 'रद्द करें') }}</button>
              <button type="submit" class="save-btn" [appLoading]="submittingModal()" [disabled]="submittingModal() || waiverReason.trim().length < 3">
                {{ submittingModal() ? themeService.t('Waiving...', 'माफ़ किया जा रहा है...') : themeService.t('Waive fine', 'जुर्माना माफ़ करें') }}
              </button>
            </div>
          </form>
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
    .save-btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .card { background: #FFFFFF; border: 1px solid #ECEAE4; border-radius: 14px; padding: 20px 22px; margin-bottom: 18px; }
    .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 12px 0 16px; }
    label, .form-field { display: flex; flex-direction: column; gap: 5px; font-size: 12.5px; font-weight: 600; color: var(--text-primary, #3A3934); min-width: 0; }
    .field-label { padding-left: 4px; }
    input, select, textarea { border: 1px solid #E2DFD7; border-radius: 9px; padding: 8px 10px; font-size: 13.5px; outline: none; background: #FFFFFF; font-family: inherit; }
    .fines-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    .fines-table th { text-align: left; font-size: 12px; color: #78766E; padding: 10px 8px; border-bottom: 1px solid #ECEAE4; }
    .fines-table td { padding: 12px 8px; border-bottom: 1px solid #F3F1EC; vertical-align: middle; }
    .name, .bold { font-weight: 600; }
    .sub { font-size: 12px; color: #78766E; }
    .actions-head { text-align: right !important; }
    .actions-cell { text-align: right; white-space: nowrap; }
    .actions { display: inline-flex; gap: 6px; align-items: center; justify-content: flex-end; }
    .mini-btn { border: 1px solid #E2DFD7; background: #FAF9F6; border-radius: 8px; padding: 5px 10px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .mini-btn.warn { color: #B42318; border-color: #F2C6BC; background: #FFF6F4; }
    .pill { padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
    .pill.unpaid { background: #FCECE8; color: #C24124; }
    .pill.partiallypaid { background: #FDF1E6; color: #B45309; }
    .pill.paid { background: #E8F5EC; color: #1E6F43; }
    .pill.waived { background: #E9F0FC; color: #2B59B5; }
    .alert { padding: 9px 12px; border-radius: 9px; font-size: 13px; margin-bottom: 14px; }
    .alert.error { background: #FCECE8; color: #B42318; }
    .alert.success { background: #E8F5EC; color: #1E6F43; }
    .empty-state { padding: 18px 14px; text-align: center; color: #6E6C64; font-size: 13.5px; background: #FAF9F6; border: 1px dashed #E2DFD7; border-radius: 10px; }
    .sk-row { height: 44px; border-radius: 8px; background: #F4F2ED; margin-bottom: 8px; }
    .my-summary { font-size: 14px; }
    .toolbar { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 14px; }
    .search-input { flex: 1; min-width: 220px; }
    .modal-backdrop { position: fixed; inset: 0; background: rgba(16, 20, 18, 0.5); display: flex; align-items: center; justify-content: center; z-index: 60; padding: 20px; }
    .modal-card { background: var(--bg-card, #FFFFFF); border: 1px solid var(--border-color, #ECEAE4); border-radius: 16px; padding: 24px; box-shadow: 0 20px 50px rgba(0,0,0,0.22); }
    .modal-card.action-modal { max-width: 460px; width: 100%; }
    .modal-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 16px; }
    .modal-header h2 { margin: 2px 0 4px; font-size: 20px; }
    .close-btn { border: 1px solid var(--border-color, #E2DFD7); background: var(--bg-surface, #FAF9F6); color: var(--text-primary, #161614); border-radius: 8px; width: 32px; height: 32px; cursor: pointer; font-weight: 700; flex-shrink: 0; }
    .modal-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 16px; }
  `]
})
export class FinesComponent implements OnInit {
  readonly loading = signal(true);
  readonly creatingFine = signal(false);
  readonly showAdd = signal(false);
  readonly fines = signal<FineItem[]>([]);
  readonly searchQuery = signal('');
  readonly reasonFilter = signal<'all' | 'overdue' | 'damage'>('all');
  readonly reasonFilterOptions: PillSelectOption[] = [
    { value: 'all', label: 'All reasons' },
    { value: 'overdue', label: 'Overdue' },
    { value: 'damage', label: 'Damaged / Lost' }
  ];
  readonly filteredFines = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const rf = this.reasonFilter();
    return this.fines().filter((f) => {
      const matchesName = !q || f.memberName.toLowerCase().includes(q);
      if (!matchesName) return false;
      if (rf === 'all') return true;
      const reason = (f.reason || '').toLowerCase();
      return rf === 'overdue' ? reason === 'overdue' : reason === 'damaged' || reason === 'lost';
    });
  });
  readonly page = signal(1);
  readonly pageSize = signal(getSavedPageSize(10));
  readonly totalCount = signal(0);
  readonly members = signal<MemberOption[]>([]);
  readonly error = signal<string | null>(null);
  readonly info = signal<string | null>(null);

  newFine = { memberId: '', type: '', amount: 100, notes: '' };

  readonly memberSelectOptions = computed<PillSelectOption[]>(() =>
    this.members().map(m => ({
      value: m.id,
      label: `${m.firstName} ${m.lastName} (${m.membershipId})`
    }))
  );

  readonly reasonSelectOptions: PillSelectOption[] = [
    { value: 'lost', label: 'Lost item (replacement cost)' },
    { value: 'damaged', label: 'Damaged item' }
  ];

  constructor(private http: HttpClient, public authService: AuthService, public themeService: ThemeService) {}

  ngOnInit(): void {
    this.loadFines();
    if (this.authService.hasPermission('fines.manage')) {
      this.http.get<{ items: MemberOption[] }>('/api/members?page=1&pageSize=100').subscribe({
        next: (res) => this.members.set(res.items),
        error: () => {}
      });
    }
  }

  onPageChange(nextPage: number): void {
    this.page.set(nextPage);
    this.loadFines(nextPage);
  }

  onPageSizeChange(nextSize: number): void {
    this.pageSize.set(nextSize);
    this.page.set(1);
    this.loadFines(1);
  }

  loadFines(targetPage = this.page()): void {
    this.loading.set(true);
    this.http.get<{ items: FineItem[]; totalCount: number }>(`/api/fines?page=${targetPage}&pageSize=${this.pageSize()}`).subscribe({
      next: (res) => {
        this.fines.set(res.items);
        this.totalCount.set(res.totalCount ?? res.items.length);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.error.set('Could not load fines.');
      }
    });
  }

  createFine(): void {
    this.error.set(null);
    this.info.set(null);
    const url = this.newFine.type === 'lost' ? '/api/fines/lost' : '/api/fines/damaged';
    this.creatingFine.set(true);
    this.http.post<FineItem>(url, {
      memberId: this.newFine.memberId,
      amount: this.newFine.amount,
      notes: this.newFine.notes
    }).subscribe({
      next: () => {
        this.creatingFine.set(false);
        this.info.set('Fine recorded.');
        this.showAdd.set(false);
        this.newFine = { memberId: '', type: '', amount: 100, notes: '' };
        this.loadFines();
      },
      error: (err) => {
        this.creatingFine.set(false);
        this.error.set(err?.error?.detail || 'Could not record fine.');
      }
    });
  }

  readonly totalOwed = computed(() =>
    this.fines()
      .filter((f) => f.status === 'Unpaid' || f.status === 'PartiallyPaid')
      .reduce((sum, f) => sum + f.balanceRemaining, 0)
  );
  readonly unpaidCount = computed(() =>
    this.fines().filter((f) => f.status === 'Unpaid' || f.status === 'PartiallyPaid').length
  );

  myFineSentence(f: FineItem): string {
    const date = new Date(f.createdOnUtc).toLocaleDateString();
    if (f.status === 'Paid') return `You paid ₹${f.amount.toFixed(2)} for this fine (charged on ${date}).`;
    if (f.status === 'Waived') return `The library waived this fine of ₹${f.amount.toFixed(2)}.`;
    const paid = f.paidAmount > 0 ? ` You have already paid ₹${f.paidAmount.toFixed(2)}.` : '';
    return `You owe ₹${f.balanceRemaining.toFixed(2)} of ₹${f.amount.toFixed(2)} (charged on ${date}).${paid}`;
  }

  readonly payingFine = signal<FineItem | null>(null);
  readonly waivingFine = signal<FineItem | null>(null);
  readonly submittingModal = signal(false);
  readonly modalError = signal<string | null>(null);
  paymentAmount = 0;
  waiverReason = '';

  payFine(f: FineItem): void {
    this.modalError.set(null);
    this.paymentAmount = Number(f.balanceRemaining.toFixed(2));
    this.payingFine.set(f);
  }

  closePayModal(): void {
    this.payingFine.set(null);
    this.modalError.set(null);
  }

  submitPayment(): void {
    const f = this.payingFine();
    if (!f || !this.paymentAmount || this.paymentAmount <= 0) return;
    this.submittingModal.set(true);
    this.modalError.set(null);

    this.http.post<FineItem>(`/api/fines/${f.id}/payments`, { amount: this.paymentAmount }).subscribe({
      next: () => {
        this.submittingModal.set(false);
        this.payingFine.set(null);
        this.info.set(this.themeService.t('Payment recorded.', 'भुगतान दर्ज किया गया।'));
        this.loadFines();
      },
      error: (err) => {
        this.submittingModal.set(false);
        this.modalError.set(err?.error?.detail || err?.error?.error || 'Payment failed.');
      }
    });
  }

  waiveFine(f: FineItem): void {
    this.modalError.set(null);
    this.waiverReason = '';
    this.waivingFine.set(f);
  }

  closeWaiveModal(): void {
    this.waivingFine.set(null);
    this.modalError.set(null);
  }

  submitWaive(): void {
    const f = this.waivingFine();
    const reason = this.waiverReason.trim();
    if (!f || reason.length < 3) return;
    this.submittingModal.set(true);
    this.modalError.set(null);

    this.http.post<FineItem>(`/api/fines/${f.id}/waive`, { reason }).subscribe({
      next: () => {
        this.submittingModal.set(false);
        this.waivingFine.set(null);
        this.info.set(this.themeService.t('Fine waived.', 'जुर्माना माफ़ किया गया।'));
        this.loadFines();
      },
      error: (err) => {
        this.submittingModal.set(false);
        this.modalError.set(err?.error?.detail || err?.error?.error || 'Waiver failed.');
      }
    });
  }
}
