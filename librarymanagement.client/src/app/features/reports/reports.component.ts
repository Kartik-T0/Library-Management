import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { VelocityTiltDirective } from '../../shared/ui/velocity-tilt.directive';
import { MagneticDirective } from '../../shared/ui/magnetic.directive';
import { PillSelectComponent, PillSelectOption } from '../../shared/ui/pill-select.component';
import { ThemeService } from '../../core/services/theme.service';

interface DashboardCounts {
  totalBooks: number;
  totalCopies: number;
  copiesOnLoan: number;
  overdueBorrows: number;
  totalMembers: number;
  unpaidFinesCount: number;
  unpaidFinesTotalAmount: number;
}

interface MonthlyCountRow {
  year: number;
  month: number;
  label: string;
  count: number;
}

interface MostBorrowedTitleRow {
  bookId: string;
  title: string;
  author: string;
  isbn: string;
  category: string;
  borrowCount: number;
}

interface OverdueByMemberRow {
  memberId: string;
  membershipId: string;
  memberName: string;
  email: string;
  overdueCount: number;
  earliestDueOnUtc: string;
}

interface FinesCollectedMonthRow {
  year: number;
  month: number;
  label: string;
  fineCount: number;
  totalAmount: number;
}

interface PieSlice {
  label: string;
  value: number;
  percent: number;
  color: string;
  path: string;
  tx: string;
  ty: string;
  startAngle: number;
  endAngle: number;
}

const PIE_COLORS = [
  '#1B4D38',
  '#2D6F52',
  '#C89B54',
  '#4C8E6D',
  '#DFB874',
  '#7AB08E',
  '#B87344',
  '#9EC89A',
  '#8C5E3C',
  '#5A7D6C'
];

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [CommonModule, FormsModule, VelocityTiltDirective, MagneticDirective, PillSelectComponent],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <div class="eyebrow"><span class="dot"></span> {{ themeService.t('Analytics & exports', 'विश्लेषण और निर्यात') }}</div>
          <h1>{{ themeService.t('Staff reports', 'कर्मचारी रिपोर्ट') }}</h1>
          <p class="subtitle">{{ themeService.t('Live tenant metrics in IST with histogram, pie chart, and CSV export support.', 'IST में लाइव आंकड़े, चार्ट और CSV निर्यात।') }}</p>
        </div>
        <div class="header-controls">
          <div class="sliding-switch" role="tablist" aria-label="Time range">
            <span
              class="switch-thumb"
              [style.transform]="'translateX(' + (activePreset() === '1m' ? 0 : activePreset() === '6m' ? 100 : 200) + '%)'">
            </span>
            <button type="button" class="switch-opt" [class.active]="activePreset() === '1m'" (click)="applyPreset('1m')">{{ themeService.t('Monthly', 'मासिक') }}</button>
            <button type="button" class="switch-opt" [class.active]="activePreset() === '6m'" (click)="applyPreset('6m')">{{ themeService.t('6 Months', '6 माह') }}</button>
            <button type="button" class="switch-opt" [class.active]="activePreset() === '1y'" (click)="applyPreset('1y')">{{ themeService.t('Yearly', 'वार्षिक') }}</button>
          </div>
          <button type="button" appMagnetic class="primary-btn" (click)="loadAll()">
            {{ themeService.t('Refresh', 'रीफ़्रेश करें') }}
          </button>
        </div>
      </div>

      <div class="alert error" *ngIf="error()">{{ error() }}</div>

      <!-- KPI Summary -->
      <section class="stats-grid" *ngIf="counts() as c">
        <div class="stat-card" appVelocityTilt [maxTilt]="3.5">
          <div class="stat-label">{{ themeService.t('Total books', 'कुल पुस्तकें') }}</div>
          <div class="stat-value">{{ c.totalBooks }}</div>
          <div class="stat-sub">{{ themeService.t('Titles in catalogue', 'सूची में शीर्षक') }}</div>
        </div>
        <div class="stat-card" appVelocityTilt [maxTilt]="3.5">
          <div class="stat-label">{{ themeService.t('Total copies', 'कुल प्रतियाँ') }}</div>
          <div class="stat-value">{{ c.totalCopies }}</div>
          <div class="stat-sub">{{ themeService.t('Excluding lost copies', 'खोई हुई प्रतियाँ छोड़कर') }}</div>
        </div>
        <div class="stat-card" appVelocityTilt [maxTilt]="3.5">
          <div class="stat-label">{{ themeService.t('Copies on borrow', 'उधार दी गई प्रतियाँ') }}</div>
          <div class="stat-value">{{ c.copiesOnLoan }}</div>
          <div class="stat-sub">{{ c.overdueBorrows }} {{ themeService.t('overdue now', 'अतिदेय') }}</div>
        </div>
        <div class="stat-card" appVelocityTilt [maxTilt]="3.5">
          <div class="stat-label">{{ themeService.t('Members', 'सदस्य') }}</div>
          <div class="stat-value">{{ c.totalMembers }}</div>
          <div class="stat-sub">{{ themeService.t('All active & inactive', 'सभी सक्रिय और निष्क्रिय') }}</div>
        </div>
        <div class="stat-card" appVelocityTilt [maxTilt]="3.5">
          <div class="stat-label">{{ themeService.t('Unpaid fines', 'अवैतनिक जुर्माना') }}</div>
          <div class="stat-value">₹{{ c.unpaidFinesTotalAmount | number:'1.2-2' }}</div>
          <div class="stat-sub">{{ c.unpaidFinesCount }} {{ themeService.t('open fine(s)', 'बकाया जुर्माना') }}</div>
        </div>
      </section>

      <!-- Row 1: Borrows Histogram + Most Borrowed Pie Chart -->
      <div class="charts-grid">
        <section class="card chart-card">
          <div class="card-head">
            <div>
              <h3>{{ themeService.t('Borrows', 'उधार') }} ({{ granularityLabel() }})</h3>
              <p class="muted">{{ themeService.t('Borrows issued per', 'प्रति') }} {{ granularityUnit() }} · {{ themeService.t('Total', 'कुल') }} {{ totalBorrows() }}</p>
            </div>
            <button type="button" class="mini-btn" (click)="exportCsv('/api/reports/borrows-per-month', 'borrows-per-month.csv', true, false)">
              {{ themeService.t('Export CSV', 'CSV निर्यात करें') }}
            </button>
          </div>
          <div class="empty-state" *ngIf="borrowsPerMonth().length === 0">{{ themeService.t('No borrows in this date range.', 'इस अवधि में कोई उधार नहीं है।') }}</div>
          <div class="hist-shell" *ngIf="borrowsPerMonth().length > 0">
            <div class="y-axis">
              <span>{{ maxBorrows() }}</span>
              <span>{{ Math.round(maxBorrows() / 2) }}</span>
              <span>0</span>
            </div>
            <div class="hist-plot">
              <div class="grid-lines" aria-hidden="true"><span></span><span></span><span></span></div>
              <div class="histogram" [class.has-hover]="hoveredBorrowIdx() !== null">
                <div
                  class="bar-col"
                  *ngFor="let row of borrowsPerMonth(); let i = index"
                  [class.hovered]="hoveredBorrowIdx() === i"
                  (mouseenter)="hoveredBorrowIdx.set(i)"
                  (mouseleave)="hoveredBorrowIdx.set(null)">
                  <div class="bar-tooltip" *ngIf="hoveredBorrowIdx() === i">
                    <strong>{{ row.label }}</strong> · {{ row.count }} borrow{{ row.count === 1 ? '' : 's' }}
                  </div>
                  <div class="bar-track" [class.thin]="borrowsPerMonth().length > 14">
                    <div class="bar-fill" [style.height.%]="barHeight(row.count, maxBorrows())"></div>
                  </div>
                  <div class="bar-lbl">{{ showAxisLabel(i, borrowsPerMonth().length) ? row.label : '' }}</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section class="card chart-card">
          <div class="card-head">
            <div>
              <h3>{{ themeService.t('Most-borrowed titles (Top 10)', 'सबसे अधिक उधार ली गई पुस्तकें (शीर्ष 10)') }}</h3>
              <p class="muted">{{ themeService.t('Share of borrows', 'उधार का हिस्सा') }} ({{ periodLabel() }})</p>
            </div>
            <div class="head-actions">
              <app-pill-select
                [options]="genreOptions()"
                [value]="category"
                (valueChange)="category = $event; loadMostBorrowed()"
                [placeholder]="themeService.t('All genres', 'सभी शैलियाँ')"
                searchPlaceholder="Search genre..."
                [clearable]="true"
                ariaLabel="Filter by genre" />
              <button type="button" class="mini-btn" (click)="exportCsv('/api/reports/most-borrowed', 'most-borrowed-titles.csv', true, true)">
                {{ themeService.t('Export CSV', 'CSV निर्यात करें') }}
              </button>
            </div>
          </div>
          <div class="empty-state" *ngIf="mostBorrowed().length === 0">{{ themeService.t('No borrows found for this period.', 'इस अवधि में कोई उधार नहीं मिला।') }}</div>
          <div class="pie-wrap" *ngIf="mostBorrowed().length > 0">
            <div class="pie-stage">
              <svg
                class="pie-svg"
                [class.has-hover]="hoveredMostBorrowedIdx() !== null"
                viewBox="0 0 156 156"
                aria-label="Most borrowed titles pie chart"
                (mousemove)="onPiePointerMove($event, mostBorrowedSlices(), hoveredMostBorrowedIdx)"
                (mouseleave)="hoveredMostBorrowedIdx.set(null)">
                <circle class="pie-ring-bg" cx="78" cy="78" r="42.5"></circle>
                <path
                  *ngFor="let s of mostBorrowedSlices(); let i = index"
                  class="pie-slice"
                  [class.active]="hoveredMostBorrowedIdx() === i"
                  [attr.d]="s.path"
                  [attr.fill]="s.color"
                  [style.--tx]="s.tx"
                  [style.--ty]="s.ty">
                </path>
                <circle class="pie-inner-well" cx="78" cy="78" r="28"></circle>
                <ng-container *ngIf="hoveredMostBorrowedSlice() as hs; else mbTotal">
                  <text x="78" y="73" text-anchor="middle" class="pie-center-num active">{{ hs.value }}</text>
                  <text x="78" y="86" text-anchor="middle" class="pie-center-pct">{{ hs.percent | number:'1.0-1' }}%</text>
                </ng-container>
                <ng-template #mbTotal>
                  <text x="78" y="75" text-anchor="middle" class="pie-center-num">{{ totalMostBorrowed() }}</text>
                  <text x="78" y="89" text-anchor="middle" class="pie-center-sub">{{ themeService.t('borrows', 'उधार') }}</text>
                </ng-template>
              </svg>
            </div>
            <ul
              class="pie-legend"
              [class.has-hover]="hoveredMostBorrowedIdx() !== null"
              (mouseleave)="hoveredMostBorrowedIdx.set(null)">
              <li
                *ngFor="let s of mostBorrowedSlices(); let i = index"
                [class.active]="hoveredMostBorrowedIdx() === i"
                (mouseenter)="hoveredMostBorrowedIdx.set(i)">
                <div class="leg-pill">
                  <span class="swatch" [style.background]="s.color"></span>
                  <span class="leg-label" [title]="s.label">{{ s.label }}</span>
                  <span class="leg-pct">{{ s.percent | number:'1.0-0' }}%</span>
                  <span class="leg-val">{{ s.value }}</span>
                </div>
              </li>
            </ul>
          </div>
        </section>
      </div>

      <!-- Row 2: Fines collected Histogram + New members Histogram -->
      <div class="charts-grid">
        <section class="card chart-card">
          <div class="card-head">
            <div>
              <h3>{{ themeService.t('Fines collected', 'एकत्रित जुर्माना') }} ({{ granularityLabel() }})</h3>
              <p class="muted">{{ themeService.t('Total paid (₹) per', 'कुल भुगतान (₹) प्रति') }} {{ granularityUnit() }} · {{ themeService.t('Total', 'कुल') }} ₹{{ totalFinesAmount() | number:'1.0-0' }}</p>
            </div>
            <button type="button" class="mini-btn" (click)="exportCsv('/api/reports/fines-collected-per-month', 'fines-collected-per-month.csv', false, false)">
              {{ themeService.t('Export CSV', 'CSV निर्यात करें') }}
            </button>
          </div>
          <div class="empty-state" *ngIf="finesPerMonth().length === 0">{{ themeService.t('No collected fines in this date range.', 'इस अवधि में कोई जुर्माना एकत्र नहीं हुआ।') }}</div>
          <div class="hist-shell" *ngIf="finesPerMonth().length > 0">
            <div class="y-axis">
              <span>₹{{ maxFines() | number:'1.0-0' }}</span>
              <span>₹{{ Math.round(maxFines() / 2) }}</span>
              <span>₹0</span>
            </div>
            <div class="hist-plot">
              <div class="grid-lines" aria-hidden="true"><span></span><span></span><span></span></div>
              <div class="histogram" [class.has-hover]="hoveredFineIdx() !== null">
                <div
                  class="bar-col"
                  *ngFor="let row of finesPerMonth(); let i = index"
                  [class.hovered]="hoveredFineIdx() === i"
                  (mouseenter)="hoveredFineIdx.set(i)"
                  (mouseleave)="hoveredFineIdx.set(null)">
                  <div class="bar-tooltip" *ngIf="hoveredFineIdx() === i">
                    <strong>{{ row.label }}</strong> · ₹{{ row.totalAmount | number:'1.2-2' }} ({{ row.fineCount }})
                  </div>
                  <div class="bar-track" [class.thin]="finesPerMonth().length > 14">
                    <div class="bar-fill amber" [style.height.%]="barHeight(row.totalAmount, maxFines())"></div>
                  </div>
                  <div class="bar-lbl">{{ showAxisLabel(i, finesPerMonth().length) ? row.label : '' }}</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section class="card chart-card">
          <div class="card-head">
            <div>
              <h3>{{ themeService.t('New members', 'नए सदस्य') }} ({{ granularityLabel() }})</h3>
              <p class="muted">{{ themeService.t('Registrations per', 'पंजीकरण प्रति') }} {{ granularityUnit() }} · {{ themeService.t('Total', 'कुल') }} {{ totalNewMembers() }}</p>
            </div>
            <button type="button" class="mini-btn" (click)="exportCsv('/api/reports/new-members-per-month', 'new-members-per-month.csv', false, false)">
              {{ themeService.t('Export CSV', 'CSV निर्यात करें') }}
            </button>
          </div>
          <div class="empty-state" *ngIf="newMembersPerMonth().length === 0">{{ themeService.t('No new members in this date range.', 'इस अवधि में कोई नया सदस्य नहीं जुड़ा।') }}</div>
          <div class="hist-shell" *ngIf="newMembersPerMonth().length > 0">
            <div class="y-axis">
              <span>{{ maxMembers() }}</span>
              <span>{{ Math.round(maxMembers() / 2) }}</span>
              <span>0</span>
            </div>
            <div class="hist-plot">
              <div class="grid-lines" aria-hidden="true"><span></span><span></span><span></span></div>
              <div class="histogram" [class.has-hover]="hoveredMemberIdx() !== null">
                <div
                  class="bar-col"
                  *ngFor="let row of newMembersPerMonth(); let i = index"
                  [class.hovered]="hoveredMemberIdx() === i"
                  (mouseenter)="hoveredMemberIdx.set(i)"
                  (mouseleave)="hoveredMemberIdx.set(null)">
                  <div class="bar-tooltip" *ngIf="hoveredMemberIdx() === i">
                    <strong>{{ row.label }}</strong> · {{ row.count }} member{{ row.count === 1 ? '' : 's' }}
                  </div>
                  <div class="bar-track" [class.thin]="newMembersPerMonth().length > 14">
                    <div class="bar-fill sage" [style.height.%]="barHeight(row.count, maxMembers())"></div>
                  </div>
                  <div class="bar-lbl">{{ showAxisLabel(i, newMembersPerMonth().length) ? row.label : '' }}</div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      <!-- Row 3: Collection Status Pie + Overdue by Member table -->
      <div class="charts-grid">
        <section class="card chart-card" *ngIf="counts()">
          <div class="card-head">
            <div>
              <h3>{{ themeService.t('Collection circulation mix', 'संग्रह परिसंचरण विवरण') }}</h3>
              <p class="muted">{{ themeService.t('Available vs. on borrow vs. overdue', 'उपलब्ध बनाम उधार बनाम अतिदेय') }}</p>
            </div>
          </div>
          <div class="pie-wrap">
            <div class="pie-stage">
              <svg
                class="pie-svg"
                [class.has-hover]="hoveredCircIdx() !== null"
                viewBox="0 0 156 156"
                aria-label="Collection circulation pie chart"
                (mousemove)="onPiePointerMove($event, circulationSlices(), hoveredCircIdx)"
                (mouseleave)="hoveredCircIdx.set(null)">
                <circle class="pie-ring-bg" cx="78" cy="78" r="42.5"></circle>
                <path
                  *ngFor="let s of circulationSlices(); let i = index"
                  class="pie-slice"
                  [class.active]="hoveredCircIdx() === i"
                  [attr.d]="s.path"
                  [attr.fill]="s.color"
                  [style.--tx]="s.tx"
                  [style.--ty]="s.ty">
                </path>
                <circle class="pie-inner-well" cx="78" cy="78" r="28"></circle>
                <ng-container *ngIf="hoveredCircSlice() as cs; else circTotal">
                  <text x="78" y="73" text-anchor="middle" class="pie-center-num active">{{ cs.value }}</text>
                  <text x="78" y="86" text-anchor="middle" class="pie-center-pct">{{ cs.percent | number:'1.0-1' }}%</text>
                </ng-container>
                <ng-template #circTotal>
                  <text x="78" y="75" text-anchor="middle" class="pie-center-num">{{ counts()!.totalCopies }}</text>
                  <text x="78" y="89" text-anchor="middle" class="pie-center-sub">{{ themeService.t('copies', 'प्रतियाँ') }}</text>
                </ng-template>
              </svg>
            </div>
            <ul
              class="pie-legend"
              [class.has-hover]="hoveredCircIdx() !== null"
              (mouseleave)="hoveredCircIdx.set(null)">
              <li
                *ngFor="let s of circulationSlices(); let i = index"
                [class.active]="hoveredCircIdx() === i"
                (mouseenter)="hoveredCircIdx.set(i)">
                <div class="leg-pill">
                  <span class="swatch" [style.background]="s.color"></span>
                  <span class="leg-label">{{ s.label }}</span>
                  <span class="leg-pct">{{ s.percent | number:'1.0-0' }}%</span>
                  <span class="leg-val">{{ s.value }}</span>
                </div>
              </li>
            </ul>
          </div>
        </section>

        <section class="card chart-card">
          <div class="card-head">
            <div>
              <h3>{{ themeService.t('Overdue by member', 'सदस्य के अनुसार अतिदेय') }}</h3>
              <p class="muted">{{ themeService.t('Open borrows past due date as of now', 'वर्तमान में नियत तिथि से अधिक बकाया उधार') }}</p>
            </div>
            <button type="button" class="mini-btn" (click)="exportCsv('/api/reports/overdue-by-member', 'overdue-by-member.csv', false, false, true)">
              {{ themeService.t('Export CSV', 'CSV निर्यात करें') }}
            </button>
          </div>
          <div class="empty-state" *ngIf="overdueByMember().length === 0">{{ themeService.t('No overdue borrows right now.', 'अभी कोई अतिदेय उधार नहीं है।') }}</div>
          <table class="report-table resp-table" *ngIf="overdueByMember().length > 0">
            <thead>
              <tr>
                <th>{{ themeService.t('Member', 'सदस्य') }}</th>
                <th>{{ themeService.t('ID', 'आईडी') }}</th>
                <th>{{ themeService.t('Overdue', 'अतिदेय') }}</th>
                <th>{{ themeService.t('Earliest due', 'सबसे पहली देय तिथि') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let row of overdueByMember()">
                <td data-label="Member">
                  <div>
                    <div class="name">{{ row.memberName }}</div>
                    <div class="muted small break-cell">{{ row.email }}</div>
                  </div>
                </td>
                <td data-label="ID" class="mono">{{ row.membershipId }}</td>
                <td data-label="Overdue"><span class="pill warn">{{ row.overdueCount }}</span></td>
                <td data-label="Earliest due">{{ row.earliestDueOnUtc | date:'mediumDate' }}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>
    </div>
  `,
  styles: [`
    .page { padding: 26px 32px 40px; max-width: 1220px; }
    .page-header { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 20px; gap: 16px; }
    .eyebrow { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: #2E6F52; margin-bottom: 6px; }
    .dot { width: 6px; height: 6px; border-radius: 50%; background: #2E6F52; }
    h1 { margin: 0; font-size: 28px; color: var(--text-primary, #161614); }
    .subtitle { margin: 4px 0 0; font-size: 13.5px; color: var(--text-muted, #6E6C64); }
    .primary-btn {
      background: #122B22; color: #D9F2B4; border: none; border-radius: 999px;
      padding: 10px 18px; font-size: 13px; font-weight: 600; cursor: pointer;
    }
    .ghost-btn {
      background: transparent; color: var(--text-primary, #161614); border: 1px solid var(--border-color, #E2DFD7);
      border-radius: 999px; padding: 9px 16px; font-size: 13px; font-weight: 600; cursor: pointer;
    }
    .mini-btn {
      border: 1px solid var(--border-color, #E2DFD7); background: var(--bg-surface, #FAF9F6);
      color: var(--text-primary, #161614); border-radius: 8px; padding: 6px 11px; font-size: 12px; font-weight: 600; cursor: pointer;
    }
    .stats-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 14px; margin-bottom: 18px; }
    .stat-card {
      background: var(--bg-card, #FFFFFF); border: 1px solid var(--border-color, #ECEAE4);
      border-radius: 14px; padding: 16px 18px;
    }
    .stat-label { font-size: 12.5px; font-weight: 600; color: var(--text-muted, #6E6C64); margin-bottom: 8px; }
    .stat-value { font-size: 26px; font-weight: 700; color: var(--text-primary, #161614); margin-bottom: 4px; }
    .stat-sub { font-size: 12px; color: var(--text-muted, #78766E); }
    .card {
      background: var(--bg-card, #FFFFFF); border: 1px solid var(--border-color, #ECEAE4);
      border-radius: 14px; padding: 18px 20px; margin-bottom: 18px;
    }
    .header-controls { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .sliding-switch {
      position: relative; display: grid; grid-template-columns: repeat(3, 1fr);
      background: var(--bg-surface, #F3F1EC); border: 1px solid var(--border-color, #E2DFD7);
      border-radius: 999px; padding: 3px; width: 270px;
    }
    .switch-thumb {
      position: absolute; top: 3px; left: 3px; bottom: 3px; width: calc((100% - 6px) / 3);
      background: #122B22; border-radius: 999px; transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
      pointer-events: none;
    }
    .switch-opt {
      position: relative; z-index: 1; border: none; background: transparent; padding: 6px 8px;
      font-size: 12px; font-weight: 600; color: var(--text-muted, #6E6C64); cursor: pointer;
      border-radius: 999px; transition: color 0.18s ease; text-align: center;
    }
    .switch-opt.active { color: #D9F2B4; }
    .head-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
    .genre-select {
      border: 1px solid var(--border-color, #E2DFD7); background: var(--bg-surface, #FAF9F6);
      color: var(--text-primary, #161614); border-radius: 8px; padding: 5px 10px;
      font-size: 12px; font-weight: 600; outline: none; cursor: pointer;
    }
    .charts-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
    .card-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 14px; }
    .card-head h3 { margin: 0; font-size: 16px; color: var(--text-primary, #161614); }
    .muted { margin: 2px 0 0; font-size: 12.5px; color: var(--text-muted, #78766E); }
    .small { font-size: 11.5px; }
    .hist-shell { display: flex; gap: 10px; align-items: stretch; height: 215px; padding-top: 28px; }
    .y-axis { display: flex; flex-direction: column; justify-content: space-between; padding-bottom: 22px; font-size: 10.5px; color: var(--text-muted, #78766E); text-align: right; min-width: 32px; }
    .hist-plot { position: relative; flex: 1; display: flex; flex-direction: column; }
    .grid-lines { position: absolute; inset: 0 0 22px 0; display: flex; flex-direction: column; justify-content: space-between; pointer-events: none; }
    .grid-lines span { border-top: 1px dashed var(--border-color, #E6E3DC); width: 100%; opacity: 0.65; }
    .histogram { position: relative; z-index: 1; display: flex; align-items: flex-end; gap: 4px; height: 100%; width: 100%; }
    .bar-col { position: relative; flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 6px; height: 100%; cursor: pointer; transition: opacity 0.18s ease; }
    .histogram.has-hover .bar-col:not(.hovered) { opacity: 0.42; }
    .bar-tooltip {
      position: absolute; bottom: calc(100% + 4px); left: 50%; transform: translateX(-50%);
      background: #122B22; color: #D9F2B4; border: 1px solid #2E6F52; border-radius: 7px;
      padding: 4px 9px; font-size: 11px; white-space: nowrap; z-index: 10; pointer-events: none;
      box-shadow: 0 6px 16px rgba(0, 0, 0, 0.25);
    }
    .bar-track {
      flex: 1; width: 100%; max-width: 22px; background: rgba(165, 201, 142, 0.08);
      border-radius: 6px 6px 2px 2px; display: flex; align-items: flex-end; overflow: hidden;
    }
    .bar-track.thin { max-width: 11px; }
    .bar-fill { width: 100%; background: linear-gradient(180deg, #3B8C68 0%, #173B2D 100%); border-radius: 6px 6px 2px 2px; transition: height 0.28s ease, filter 0.18s ease; }
    .bar-col.hovered .bar-fill { filter: brightness(1.22); box-shadow: 0 0 12px rgba(46, 111, 82, 0.45); }
    .bar-fill.amber { background: linear-gradient(180deg, #E29B5E 0%, #B9733C 100%); }
    .bar-col.hovered .bar-fill.amber { box-shadow: 0 0 12px rgba(212, 141, 82, 0.45); }
    .bar-fill.sage { background: linear-gradient(180deg, #B5D99C 0%, #2E6F52 100%); }
    .bar-col.hovered .bar-fill.sage { box-shadow: 0 0 12px rgba(165, 201, 142, 0.45); }
    .bar-lbl { height: 16px; font-size: 10px; color: var(--text-muted, #78766E); white-space: nowrap; overflow: visible; }
    .report-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .report-table th { text-align: left; font-size: 11.5px; color: var(--text-muted, #78766E); padding: 8px 6px; border-bottom: 1px solid var(--border-color, #ECEAE4); }
    .report-table td { padding: 9px 6px; border-bottom: 1px solid var(--border-color, #F3F1EC); }
    .name { font-weight: 600; color: var(--text-primary, #161614); }
    .mono { font-family: ui-monospace, monospace; font-size: 12px; }
    .pill.warn { background: #FCECE8; color: #B42318; padding: 2px 9px; border-radius: 999px; font-size: 12px; font-weight: 700; }
    .empty-state { padding: 24px 14px; text-align: center; color: var(--text-muted, #6E6C64); font-size: 13px; background: var(--bg-surface, #FAF9F6); border: 1px dashed var(--border-color, #E2DFD7); border-radius: 10px; }
    .alert.error { background: #FCECE8; color: #B42318; padding: 10px 14px; border-radius: 10px; font-size: 13px; margin-bottom: 14px; }
    @media (max-width: 1024px) {
      .stats-grid { grid-template-columns: repeat(2, 1fr); }
      .charts-grid { grid-template-columns: 1fr; }
    }
    @media (max-width: 640px) {
      .page-header { flex-direction: column; align-items: stretch; }
      .header-controls { width: 100%; justify-content: space-between; }
      .sliding-switch { flex: 1; width: auto; min-width: 0; }
      .stats-grid { grid-template-columns: repeat(2, 1fr); gap: 10px; }
      .stat-value { font-size: 22px; }
      .card-head { flex-direction: column; align-items: stretch; gap: 10px; }
      .head-actions { width: 100%; justify-content: space-between; flex-wrap: wrap; }
      .pie-wrap { flex-direction: column; align-items: center; gap: 14px; }
      .pie-legend { width: 100%; max-height: none; }
      .hist-shell { height: 185px; padding-top: 22px; gap: 6px; }
      .bar-lbl { font-size: 8.5px; }
    }
    @media (max-width: 400px) {
      .stats-grid { grid-template-columns: 1fr; }
    }
  `]
})
export class ReportsComponent implements OnInit {
  readonly Math = Math;

  readonly counts = signal<DashboardCounts | null>(null);
  readonly borrowsPerMonth = signal<MonthlyCountRow[]>([]);
  readonly mostBorrowed = signal<MostBorrowedTitleRow[]>([]);
  readonly overdueByMember = signal<OverdueByMemberRow[]>([]);
  readonly finesPerMonth = signal<FinesCollectedMonthRow[]>([]);
  readonly newMembersPerMonth = signal<MonthlyCountRow[]>([]);
  readonly error = signal<string | null>(null);

  readonly activePreset = signal<'1m' | '6m' | '1y'>('1m');
  readonly hoveredBorrowIdx = signal<number | null>(null);
  readonly hoveredFineIdx = signal<number | null>(null);
  readonly hoveredMemberIdx = signal<number | null>(null);
  readonly hoveredMostBorrowedIdx = signal<number | null>(null);
  readonly hoveredCircIdx = signal<number | null>(null);
  readonly genres = signal<string[]>(['Fiction', 'Non-Fiction', 'Technology', 'Science', 'History', 'Arts', 'Biography']);
  readonly genreOptions = computed<PillSelectOption[]>(() =>
    this.genres().map(g => ({ value: g, label: g }))
  );

  fromDate = '';
  toDate = '';
  category = '';
  period: '1m' | '6m' | '1y' | 'all' = '1m';

  readonly maxBorrows = computed(() => Math.max(1, ...this.borrowsPerMonth().map(r => r.count)));
  readonly maxFines = computed(() => Math.max(1, ...this.finesPerMonth().map(r => r.totalAmount)));
  readonly maxMembers = computed(() => Math.max(1, ...this.newMembersPerMonth().map(r => r.count)));
  readonly totalBorrows = computed(() => this.borrowsPerMonth().reduce((s, r) => s + r.count, 0));
  readonly totalFinesAmount = computed(() => this.finesPerMonth().reduce((s, r) => s + r.totalAmount, 0));
  readonly totalNewMembers = computed(() => this.newMembersPerMonth().reduce((s, r) => s + r.count, 0));
  readonly totalMostBorrowed = computed(() => this.mostBorrowed().reduce((s, r) => s + r.borrowCount, 0));

  readonly mostBorrowedSlices = computed(() =>
    this.buildPieSlices(this.mostBorrowed().map((r, i) => ({
      label: r.title,
      value: r.borrowCount,
      color: PIE_COLORS[i % PIE_COLORS.length]
    })))
  );

  readonly circulationSlices = computed(() => {
    const c = this.counts();
    if (!c) return [];
    const onLoanOnTime = Math.max(0, c.copiesOnLoan - c.overdueBorrows);
    const availableOrOther = Math.max(0, c.totalCopies - c.copiesOnLoan);
    return this.buildPieSlices([
      { label: 'Available / other', value: availableOrOther, color: '#26654A' },
      { label: 'On borrow (on time)', value: onLoanOnTime, color: '#C89B54' },
      { label: 'Overdue borrows', value: c.overdueBorrows, color: '#C45A3B' }
    ].filter(x => x.value > 0));
  });

  readonly hoveredMostBorrowedSlice = computed(() => {
    const idx = this.hoveredMostBorrowedIdx();
    const list = this.mostBorrowedSlices();
    return idx !== null && idx >= 0 && idx < list.length ? list[idx] : null;
  });

  readonly hoveredCircSlice = computed(() => {
    const idx = this.hoveredCircIdx();
    const list = this.circulationSlices();
    return idx !== null && idx >= 0 && idx < list.length ? list[idx] : null;
  });

  constructor(private http: HttpClient, public themeService: ThemeService) {
    this.setCurrentIstMonthDefaults();
  }

  ngOnInit(): void {
    this.loadGenres();
    this.loadAll();
  }

  private loadGenres(): void {
    this.http.get<{ items: { category: string }[] }>('/api/books?page=1&pageSize=100').subscribe({
      next: (res) => {
        const merged = new Set(this.genres());
        for (const b of res.items) {
          if (b.category?.trim()) merged.add(b.category.trim());
        }
        this.genres.set([...merged].sort());
      },
      error: () => {}
    });
  }

  loadMostBorrowed(): void {
    let topParams = new HttpParams().set('period', this.period).set('limit', '10');
    if (this.category.trim()) topParams = topParams.set('category', this.category.trim());
    this.http.get<MostBorrowedTitleRow[]>('/api/reports/most-borrowed', { params: topParams }).subscribe({
      next: (res) => this.mostBorrowed.set(res),
      error: (err) => this.error.set(err?.error?.detail || 'Could not load most-borrowed titles.')
    });
  }

  applyPreset(preset: '1m' | '6m' | '1y'): void {
    this.activePreset.set(preset);
    this.period = preset;
    const istNow = new Date(Date.now() + 330 * 60 * 1000);
    const y = istNow.getUTCFullYear();
    const m = istNow.getUTCMonth();
    const end = new Date(Date.UTC(y, m + 1, 0));
    const start = preset === '1m'
      ? new Date(Date.UTC(y, m, 1))
      : preset === '6m'
        ? new Date(Date.UTC(y, m - 5, 1))
        : new Date(Date.UTC(y, m - 11, 1));
    this.fromDate = start.toISOString().slice(0, 10);
    this.toDate = end.toISOString().slice(0, 10);
    this.loadAll();
  }

  resetFilters(): void {
    this.category = '';
    this.applyPreset('1m');
  }

  loadAll(): void {
    this.error.set(null);

    if (this.fromDate && this.toDate && this.fromDate > this.toDate) {
      this.error.set('Invalid date range: From date must be on or before To date.');
      return;
    }

    this.http.get<DashboardCounts>('/api/dashboard/counts').subscribe({
      next: (res) => this.counts.set(res),
      error: (err) => this.error.set(err?.error?.detail || 'Could not load dashboard counts.')
    });

    const monthlyParams = this.buildMonthlyParams(true);
    this.http.get<MonthlyCountRow[]>('/api/reports/borrows-per-month', { params: monthlyParams }).subscribe({
      next: (res) => this.borrowsPerMonth.set(res),
      error: (err) => this.error.set(err?.error?.detail || 'Could not load borrows per month.')
    });

    const noCatParams = this.buildMonthlyParams(false);
    this.http.get<FinesCollectedMonthRow[]>('/api/reports/fines-collected-per-month', { params: noCatParams }).subscribe({
      next: (res) => this.finesPerMonth.set(res),
      error: (err) => this.error.set(err?.error?.detail || 'Could not load fines collected.')
    });

    this.http.get<MonthlyCountRow[]>('/api/reports/new-members-per-month', { params: noCatParams }).subscribe({
      next: (res) => this.newMembersPerMonth.set(res),
      error: (err) => this.error.set(err?.error?.detail || 'Could not load new members.')
    });

    this.loadMostBorrowed();

    this.http.get<OverdueByMemberRow[]>('/api/reports/overdue-by-member').subscribe({
      next: (res) => this.overdueByMember.set(res),
      error: (err) => this.error.set(err?.error?.detail || 'Could not load overdue members.')
    });
  }

  exportCsv(
    endpoint: string,
    fileName: string,
    includeCategory: boolean,
    isMostBorrowed: boolean,
    noDateRange = false
  ): void {
    let params = new HttpParams().set('format', 'csv');
    if (!noDateRange) {
      if (isMostBorrowed) {
        params = params.set('period', this.period).set('limit', '10');
      } else {
        if (this.fromDate) params = params.set('from', this.fromDate);
        if (this.toDate) params = params.set('to', this.toDate);
      }
    }
    if (includeCategory && this.category.trim()) {
      params = params.set('category', this.category.trim());
    }

    this.http.get(endpoint, { params, responseType: 'blob' }).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: () => this.error.set(`Could not export ${fileName}.`)
    });
  }

  barHeight(value: number, max: number): number {
    if (max <= 0 || value <= 0) return 0;
    return Math.max(4, Math.round((value / max) * 100));
  }

  showAxisLabel(index: number, total: number): boolean {
    if (total <= 12) return true;
    const step = total > 24 ? 5 : 4;
    return index === 0 || index === total - 1 || index % step === 0;
  }

  granularityLabel(): string {
    const len = this.borrowsPerMonth().length;
    if (len > 27) return 'Daily';
    if (len > 14) return 'Weekly';
    return 'Monthly';
  }

  granularityUnit(): string {
    const len = this.borrowsPerMonth().length;
    if (len > 27) return 'IST day';
    if (len > 14) return 'IST week';
    return 'IST month';
  }

  periodLabel(): string {
    switch (this.period) {
      case '1m': return 'Last 1 month';
      case '6m': return 'Last 6 months';
      case '1y': return 'Last 1 year';
      default: return 'All time';
    }
  }

  private buildMonthlyParams(includeCategory: boolean): HttpParams {
    let params = new HttpParams();
    if (this.fromDate) params = params.set('from', this.fromDate);
    if (this.toDate) params = params.set('to', this.toDate);
    if (includeCategory && this.category.trim()) params = params.set('category', this.category.trim());
    return params;
  }

  private setCurrentIstMonthDefaults(): void {
    const istNow = new Date(Date.now() + 330 * 60 * 1000);
    const y = istNow.getUTCFullYear();
    const m = istNow.getUTCMonth();
    const first = new Date(Date.UTC(y, m, 1));
    const last = new Date(Date.UTC(y, m + 1, 0));
    this.fromDate = first.toISOString().slice(0, 10);
    this.toDate = last.toISOString().slice(0, 10);
  }

  onPiePointerMove(
    event: MouseEvent,
    slices: PieSlice[],
    targetSignal: { (): number | null; set(v: number | null): void }
  ): void {
    if (slices.length === 0) {
      if (targetSignal() !== null) targetSignal.set(null);
      return;
    }

    const svg = event.currentTarget as SVGSVGElement | null;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const x = ((event.clientX - rect.left) / rect.width) * 156 - 78;
    const y = ((event.clientY - rect.top) / rect.height) * 156 - 78;
    const dist = Math.hypot(x, y);
    const current = targetSignal();

    // Radial hysteresis so resting near the inner hole (r=28) or outer rim (R=53) never oscillates
    const minR = current !== null ? 22.5 : 28.5;
    const maxR = current !== null ? 64 : 56.5;
    if (dist < minR || dist > maxR) {
      if (current !== null) targetSignal.set(null);
      return;
    }

    if (slices.length === 1) {
      if (current !== 0) targetSignal.set(0);
      return;
    }

    // Clockwise angle in [0, 2*PI) starting from 12 o'clock (-PI/2)
    let angle = Math.atan2(y, x) + Math.PI / 2;
    if (angle < 0) angle += Math.PI * 2;

    // Angular hysteresis (~2.2 deg deadband) so resting between two slices never jitters
    if (current !== null && current >= 0 && current < slices.length) {
      const cur = slices[current];
      const tol = Math.min(0.038, (cur.endAngle - cur.startAngle) * 0.25);
      if (this.isAngleWithin(angle, cur.startAngle - tol, cur.endAngle + tol)) {
        return;
      }
    }

    const nextIdx = slices.findIndex((s) => angle >= s.startAngle && angle < s.endAngle);
    const resolved = nextIdx >= 0 ? nextIdx : slices.length - 1;
    if (resolved !== current) {
      targetSignal.set(resolved);
      this.scrollLegendIntoView(svg, resolved);
    }
  }

  private scrollLegendIntoView(svg: SVGSVGElement, idx: number): void {
    const list = svg.closest('.pie-wrap')?.querySelector('.pie-legend') as HTMLElement | null;
    const row = list?.children[idx] as HTMLElement | undefined;
    if (!list || !row) return;
    const top = row.offsetTop;
    const bottom = top + row.offsetHeight;
    if (top >= list.scrollTop && bottom <= list.scrollTop + list.clientHeight) return;
    list.scrollTo({
      top: Math.max(0, top - (list.clientHeight - row.offsetHeight) / 2),
      behavior: 'smooth'
    });
  }

  private isAngleWithin(angle: number, start: number, end: number): boolean {
    const twoPi = Math.PI * 2;
    if (start < 0 && angle >= twoPi + start) return true;
    if (end > twoPi && angle <= end - twoPi) return true;
    return angle >= start && angle <= end;
  }

  private buildPieSlices(items: { label: string; value: number; color: string }[]): PieSlice[] {
    const total = items.reduce((s, i) => s + i.value, 0);
    if (total <= 0) return [];
    const cx = 78;
    const cy = 78;
    const R = 53;
    const r = 31;

    if (items.length === 1) {
      const item = items[0];
      const path = [
        `M ${cx} ${cy - R}`,
        `A ${R} ${R} 0 1 1 ${cx} ${cy + R}`,
        `A ${R} ${R} 0 1 1 ${cx} ${cy - R}`,
        `M ${cx} ${cy - r}`,
        `A ${r} ${r} 0 1 0 ${cx} ${cy + r}`,
        `A ${r} ${r} 0 1 0 ${cx} ${cy - r}`,
        'Z'
      ].join(' ');
      return [{
        label: item.label,
        value: item.value,
        percent: 100,
        color: item.color,
        path,
        tx: '0px',
        ty: '0px',
        startAngle: 0,
        endAngle: Math.PI * 2
      }];
    }

    const gap = 0.026;
    let currentAngle = -Math.PI / 2;
    let normStart = 0;
    return items.map((item) => {
      const fraction = item.value / total;
      const rawSweep = fraction * Math.PI * 2;
      const pad = rawSweep > gap * 1.8 ? gap / 2 : 0;
      const a0 = currentAngle + pad;
      const a1 = currentAngle + rawSweep - pad;
      const startAngle = normStart;
      const endAngle = normStart + rawSweep;
      currentAngle += rawSweep;
      normStart = endAngle;

      const x0 = cx + R * Math.cos(a0);
      const y0 = cy + R * Math.sin(a0);
      const x1 = cx + R * Math.cos(a1);
      const y1 = cy + R * Math.sin(a1);
      const x2 = cx + r * Math.cos(a1);
      const y2 = cy + r * Math.sin(a1);
      const x3 = cx + r * Math.cos(a0);
      const y3 = cy + r * Math.sin(a0);
      const largeArc = a1 - a0 > Math.PI ? 1 : 0;

      const path = [
        `M ${x0.toFixed(2)} ${y0.toFixed(2)}`,
        `A ${R} ${R} 0 ${largeArc} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`,
        `L ${x2.toFixed(2)} ${y2.toFixed(2)}`,
        `A ${r} ${r} 0 ${largeArc} 0 ${x3.toFixed(2)} ${y3.toFixed(2)}`,
        'Z'
      ].join(' ');

      const mid = (a0 + a1) / 2;
      const tx = `${(Math.cos(mid) * 5.2).toFixed(2)}px`;
      const ty = `${(Math.sin(mid) * 5.2).toFixed(2)}px`;

      return {
        label: item.label,
        value: item.value,
        percent: fraction * 100,
        color: item.color,
        path,
        tx,
        ty,
        startAngle,
        endAngle
      };
    });
  }
}
