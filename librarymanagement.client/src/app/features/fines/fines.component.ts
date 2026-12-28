import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { MagneticDirective } from '../../shared/ui/magnetic.directive';
import { PillSelectComponent, PillSelectOption } from '../../shared/ui/pill-select.component';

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
  imports: [CommonModule, FormsModule, MagneticDirective, PillSelectComponent],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <div class="eyebrow"><span class="dot"></span> {{ themeService.t('Billing', 'बिलिंग') }}</div>
          <h1>{{ authService.hasPermission('fines.manage') ? themeService.t('Fines & payments', 'जुर्माना और भुगतान') : themeService.t('Your fines', 'आपका जुर्माना') }}</h1>
          <p class="subtitle">
            {{ authService.hasPermission('fines.manage')
              ? themeService.t('Track overdue charges, record desk cash payments, and manage waivers (INR).', 'बकाया शुल्क, नकद भुगतान और छूट (INR) प्रबंधित करें।')
              : themeService.t('View your overdue charges and payment status (INR).', 'अपना बकाया जुर्माना और भुगतान स्थिति देखें (INR)।') }}
          </p>
        </div>
        <button *ngIf="authService.hasPermission('fines.manage')" type="button" appMagnetic class="add-btn" (click)="showAdd.set(!showAdd())">
          {{ showAdd() ? themeService.t('Close', 'बंद करें') : themeService.t('+ Charge fine', '+ जुर्माना लगाएं') }}
        </button>
      </div>

      <div class="alert error" *ngIf="error()">{{ error() }}</div>
      <div class="alert success" *ngIf="info()">{{ info() }}</div>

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
        <button type="submit" class="save-btn" [disabled]="!newFine.memberId || !newFine.type">Record fine</button>
      </form>

      <div class="card">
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
              <tr *ngFor="let f of fines()">
                <td [attr.data-label]="authService.hasPermission('fines.manage') ? 'Member' : 'Details'">
                  <div>
                    <div class="name" *ngIf="authService.hasPermission('fines.manage')">{{ f.memberName }}</div>
                    <div class="sub" *ngIf="f.notes">{{ f.notes }}</div>
                    <div class="sub" *ngIf="f.waiverReason">Waiver: {{ f.waiverReason }}</div>
                    <div class="sub" *ngIf="!authService.hasPermission('fines.manage') && !f.notes && !f.waiverReason">—</div>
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

        <ng-template #skel>
          <div class="sk-row" *ngFor="let r of [1,2,3]"></div>
        </ng-template>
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
    input, select { border: 1px solid #E2DFD7; border-radius: 9px; padding: 8px 10px; font-size: 13.5px; outline: none; background: #FFFFFF; }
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
  `]
})
export class FinesComponent implements OnInit {
  readonly loading = signal(true);
  readonly showAdd = signal(false);
  readonly fines = signal<FineItem[]>([]);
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

  loadFines(): void {
    this.loading.set(true);
    this.http.get<{ items: FineItem[] }>('/api/fines?page=1&pageSize=50').subscribe({
      next: (res) => {
        this.fines.set(res.items);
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
    this.http.post<FineItem>(url, {
      memberId: this.newFine.memberId,
      amount: this.newFine.amount,
      notes: this.newFine.notes
    }).subscribe({
      next: () => {
        this.info.set('Fine recorded.');
        this.showAdd.set(false);
        this.newFine = { memberId: '', type: '', amount: 100, notes: '' };
        this.loadFines();
      },
      error: (err) => this.error.set(err?.error?.detail || 'Could not record fine.')
    });
  }

  payFine(f: FineItem): void {
    const raw = window.prompt(`Enter cash payment amount (max ₹${f.balanceRemaining.toFixed(2)}):`, f.balanceRemaining.toFixed(2));
    if (!raw) return;
    const amount = Number(raw);
    if (!amount || amount <= 0) return;

    this.http.post<FineItem>(`/api/fines/${f.id}/payments`, { amount }).subscribe({
      next: () => {
        this.info.set('Payment recorded.');
        this.loadFines();
      },
      error: (err) => this.error.set(err?.error?.detail || 'Payment failed.')
    });
  }

  waiveFine(f: FineItem): void {
    const reason = window.prompt('Enter waiver reason:');
    if (!reason || reason.trim().length < 3) return;

    this.http.post<FineItem>(`/api/fines/${f.id}/waive`, { reason: reason.trim() }).subscribe({
      next: () => {
        this.info.set('Fine waived.');
        this.loadFines();
      },
      error: (err) => this.error.set(err?.error?.detail || 'Waiver failed.')
    });
  }
}
