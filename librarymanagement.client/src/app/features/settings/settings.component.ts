import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { SquashToggleComponent } from '../../shared/ui/squash-toggle.component';
import { MagneticDirective } from '../../shared/ui/magnetic.directive';
import { ThemeService } from '../../core/services/theme.service';

interface CirculationPolicy {
  loanPeriodDays: number;
  skipWeekends: boolean;
  maxItemsPerMember: number;
  maxRenewals: number;
  allowRenewalWhenOverdue: boolean;
  blockRenewalWhenHeld: boolean;
  gracePeriodDays: number;
  dailyOverdueRate: number;
  fineBlockThreshold: number | null;
  updatedAtUtc: string | null;
}

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, SquashToggleComponent, MagneticDirective],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <div class="eyebrow"><span class="dot"></span> {{ themeService.t('Tenant Admin', 'व्यवस्थापक') }}</div>
          <h1>{{ themeService.t('Borrowing policy', 'उधार नीति') }}</h1>
          <p class="subtitle">{{ themeService.t('Configure borrowing periods, book limits, renewals, and grace periods for this library.', 'इस पुस्तकालय के लिए उधार अवधि, सीमाएँ और नवीनीकरण नियम सेट करें।') }}</p>
        </div>
      </div>

      <div class="alert error" *ngIf="error()">{{ error() }}</div>
      <div class="alert success" *ngIf="info()">{{ info() }}</div>

      <form class="card" (ngSubmit)="savePolicy()" *ngIf="!loading(); else skel">
        <div class="grid-2">
          <label>
            <span>{{ themeService.t('Standard borrowing period (days)', 'मानक उधार अवधि (दिन)') }}</span>
            <input type="number" min="1" max="365" [(ngModel)]="policy.loanPeriodDays" name="loanPeriodDays" required />
          </label>
          <label>
            <span>{{ themeService.t('Max books borrowed per member', 'प्रति सदस्य अधिकतम पुस्तकें') }}</span>
            <input type="number" min="1" max="100" [(ngModel)]="policy.maxItemsPerMember" name="maxItemsPerMember" required />
          </label>
          <label>
            <span>{{ themeService.t('Max renewals per borrow (0 disables)', 'अधिकतम नवीनीकरण (0 = बंद)') }}</span>
            <input type="number" min="0" max="20" [(ngModel)]="policy.maxRenewals" name="maxRenewals" required />
          </label>
          <label>
            <span>{{ themeService.t('Grace period before overdue (days)', 'अतिदेय से पहले छूट अवधि (दिन)') }}</span>
            <input type="number" min="0" max="60" [(ngModel)]="policy.gracePeriodDays" name="gracePeriodDays" required />
          </label>
          <label>
            <span>{{ themeService.t('Per-day overdue fine (INR)', 'प्रतिदिन अतिदेय जुर्माना (INR)') }}</span>
            <input type="number" min="0" max="10000" step="0.5" [(ngModel)]="policy.dailyOverdueRate" name="dailyOverdueRate" required />
          </label>
          <label>
            <span>{{ themeService.t('Fine block threshold (optional)', 'जुर्माना ब्लॉक सीमा (वैकल्पिक)') }}</span>
            <input type="number" min="0" step="0.5" [(ngModel)]="policy.fineBlockThreshold" name="fineBlockThreshold" placeholder="No limit" />
          </label>
        </div>

        <div class="toggles">
          <div class="toggle-row">
            <div>
              <div class="t-title">{{ themeService.t('Skip weekends on due dates', 'नियत तिथि में सप्ताहांत छोड़ें') }}</div>
              <div class="t-sub">{{ themeService.t('Count only Monday–Friday when calculating due dates.', 'नियत तिथि गिनते समय केवल सोमवार–शुक्रवार गिनें।') }}</div>
            </div>
            <app-squash-toggle [checked]="policy.skipWeekends" (checkedChange)="policy.skipWeekends = $event" label="Skip weekends" />
          </div>

          <div class="toggle-row">
            <div>
              <div class="t-title">{{ themeService.t('Allow renewal when overdue', 'अतिदेय होने पर नवीनीकरण की अनुमति दें') }}</div>
              <div class="t-sub">{{ themeService.t('Let members renew borrowed books that are already past their due date + grace period.', 'नियत तिथि बीतने के बाद भी सदस्यों को नवीनीकरण करने दें।') }}</div>
            </div>
            <app-squash-toggle [checked]="policy.allowRenewalWhenOverdue" (checkedChange)="policy.allowRenewalWhenOverdue = $event" label="Allow overdue renewal" />
          </div>

          <div class="toggle-row">
            <div>
              <div class="t-title">{{ themeService.t('Block renewal when item is held', 'आरक्षित होने पर नवीनीकरण रोकें') }}</div>
              <div class="t-sub">{{ themeService.t('Prevent renewal if another member has an active hold.', 'यदि किसी अन्य सदस्य का आरक्षण सक्रिय है तो नवीनीकरण रोकें।') }}</div>
            </div>
            <app-squash-toggle [checked]="policy.blockRenewalWhenHeld" (checkedChange)="policy.blockRenewalWhenHeld = $event" label="Block renewal when held" />
          </div>
        </div>

        <div class="actions">
          <button type="submit" appMagnetic class="save-btn" [disabled]="saving()">
            {{ saving() ? themeService.t('Saving...', 'सहेजा जा रहा है...') : themeService.t('Save policy', 'नीति सहेजें') }}
          </button>
          <button type="button" class="reset-btn" [disabled]="saving()" (click)="resetDefaults()">
            {{ themeService.t('Reset to defaults', 'डिफ़ॉल्ट रीसेट करें') }}
          </button>
          <span class="updated" *ngIf="policy.updatedAtUtc">Last updated: {{ policy.updatedAtUtc | date:'medium' }}</span>
        </div>
      </form>

      <ng-template #skel>
        <div class="card skel"></div>
      </ng-template>
    </div>
  `,
  styles: [`
    .page { padding: 26px 32px 40px; max-width: 920px; }
    .page-header { margin-bottom: 20px; }
    .eyebrow { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: #2E6F52; margin-bottom: 6px; }
    .dot { width: 6px; height: 6px; border-radius: 50%; background: #2E6F52; }
    h1 { margin: 0; font-size: 28px; color: #161614; }
    .subtitle { margin: 4px 0 0; font-size: 13.5px; color: #6E6C64; }
    .card { background: #FFFFFF; border: 1px solid #ECEAE4; border-radius: 14px; padding: 24px; }
    .card.skel { height: 260px; background: #F1EFEA; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 20px; }
    label { display: flex; flex-direction: column; gap: 5px; font-size: 12.5px; font-weight: 600; color: #3A3934; }
    input { border: 1px solid #E2DFD7; border-radius: 9px; padding: 9px 11px; font-size: 13.5px; outline: none; }
    input:focus { border-color: #122B22; }
    .toggles { display: flex; flex-direction: column; gap: 14px; border-top: 1px solid #F0EDE6; padding-top: 18px; margin-bottom: 22px; }
    .toggle-row { display: flex; justify-content: space-between; align-items: center; gap: 16px; }
    .t-title { font-size: 13.5px; font-weight: 600; color: #161614; }
    .t-sub { font-size: 12.5px; color: #78766E; }
    .actions { display: flex; align-items: center; gap: 14px; }
    .save-btn {
      background: #122B22; color: #D9F2B4; border: none; border-radius: 999px;
      padding: 10px 20px; font-size: 13.5px; font-weight: 600; cursor: pointer;
    }
    .save-btn:disabled { opacity: 0.6; cursor: not-allowed; }
    .reset-btn {
      background: var(--bg-surface, #FAF9F6); color: var(--text-primary, #161614);
      border: 1px solid var(--border-color, #E2DFD7); border-radius: 999px;
      padding: 10px 18px; font-size: 13.5px; font-weight: 600; cursor: pointer;
    }
    .reset-btn:hover { background: var(--bg-hover, #F1EFE9); }
    .reset-btn:disabled { opacity: 0.6; cursor: not-allowed; }
    .updated { font-size: 12px; color: #78766E; }
    .alert { padding: 9px 12px; border-radius: 9px; font-size: 13px; margin-bottom: 14px; }
    .alert.error { background: #FCECE8; color: #B42318; }
    .alert.success { background: #E8F5EC; color: #1E6F43; }
    @media (max-width: 640px) {
      .toggle-row { align-items: flex-start; gap: 12px; }
      .toggle-row > div:first-child { flex: 1; min-width: 0; }
      .toggle-row app-squash-toggle { flex-shrink: 0; margin-top: 2px; }
      .actions { flex-wrap: wrap; gap: 10px; }
      .save-btn, .reset-btn { flex: 1; min-width: 140px; text-align: center; }
      .updated { width: 100%; }
    }
  `]
})
export class SettingsComponent implements OnInit {
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly info = signal<string | null>(null);

  policy: CirculationPolicy = {
    loanPeriodDays: 14,
    skipWeekends: false,
    maxItemsPerMember: 5,
    maxRenewals: 2,
    allowRenewalWhenOverdue: false,
    blockRenewalWhenHeld: true,
    gracePeriodDays: 0,
    dailyOverdueRate: 5,
    fineBlockThreshold: null,
    updatedAtUtc: null
  };

  constructor(private http: HttpClient, public themeService: ThemeService) {}

  ngOnInit(): void {
    this.http.get<CirculationPolicy>('/api/circulation/policy').subscribe({
      next: (res) => {
        this.policy = res;
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.status === 401 ? 'Sign in to view circulation policy.' : 'Could not load policy.');
      }
    });
  }

  resetDefaults(): void {
    this.policy = {
      ...this.policy,
      loanPeriodDays: 14,
      skipWeekends: false,
      maxItemsPerMember: 5,
      maxRenewals: 2,
      allowRenewalWhenOverdue: false,
      blockRenewalWhenHeld: true,
      gracePeriodDays: 0,
      dailyOverdueRate: 5,
      fineBlockThreshold: null
    };
    this.savePolicy();
  }

  savePolicy(): void {
    this.saving.set(true);
    this.error.set(null);
    this.info.set(null);

    this.http.put<CirculationPolicy>('/api/circulation/policy', this.policy).subscribe({
      next: (res) => {
        this.policy = res;
        this.saving.set(false);
        this.info.set('Circulation policy saved for this library.');
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(
          err?.status === 403
            ? 'Only a Tenant Admin can update circulation policy.'
            : (err?.error?.detail || 'Could not save policy.')
        );
      }
    });
  }
}
