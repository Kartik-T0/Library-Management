import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { VelocityTiltDirective } from '../../shared/ui/velocity-tilt.directive';
import { MagneticDirective } from '../../shared/ui/magnetic.directive';
import { PillSelectComponent, PillSelectOption } from '../../shared/ui/pill-select.component';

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
  dashArray: string;
  dashOffset: number;
}

const PIE_COLORS = [
  '#122B22',
  '#2E6F52',
  '#6F9F7D',
  '#A5C98E',
  '#D48D52',
  '#B9733C',
  '#4F46E5',
  '#0EA5E9',
  '#D97706',
  '#64748B'
];

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [CommonModule, FormsModule, VelocityTiltDirective, MagneticDirective, PillSelectComponent],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <div class="eyebrow"><span class="dot"></span> Analytics &amp; exports</div>
          <h1>Staff reports</h1>
          <p class="subtitle">Live tenant metrics in IST with histogram, pie chart, and CSV export support.</p>
        </div>
        <div class="header-controls">
          <div class="sliding-switch" role="tablist" aria-label="Time range">
            <span
              class="switch-thumb"
              [style.transform]="'translateX(' + (activePreset() === '1m' ? 0 : activePreset() === '6m' ? 100 : 200) + '%)'">
            </span>
            <button type="button" class="switch-opt" [class.active]="activePreset() === '1m'" (click)="applyPreset('1m')">Monthly</button>
            <button type="button" class="switch-opt" [class.active]="activePreset() === '6m'" (click)="applyPreset('6m')">6 Months</button>
            <button type="button" class="switch-opt" [class.active]="activePreset() === '1y'" (click)="applyPreset('1y')">Yearly</button>
          </div>
          <button type="button" appMagnetic class="primary-btn" (click)="loadAll()">
            Refresh
          </button>
        </div>
      </div>

      <div class="alert error" *ngIf="error()">{{ error() }}</div>

      <!-- KPI Summary -->
      <section class="stats-grid" *ngIf="counts() as c">
        <div class="stat-card" appVelocityTilt [maxTilt]="3.5">
          <div class="stat-label">Total books</div>
          <div class="stat-value">{{ c.totalBooks }}</div>
          <div class="stat-sub">Titles in catalogue</div>
        </div>
        <div class="stat-card" appVelocityTilt [maxTilt]="3.5">
          <div class="stat-label">Total copies</div>
          <div class="stat-value">{{ c.totalCopies }}</div>
          <div class="stat-sub">Excluding lost copies</div>
        </div>
        <div class="stat-card" appVelocityTilt [maxTilt]="3.5">
          <div class="stat-label">Copies on loan</div>
          <div class="stat-value">{{ c.copiesOnLoan }}</div>
          <div class="stat-sub">{{ c.overdueBorrows }} overdue now</div>
        </div>
        <div class="stat-card" appVelocityTilt [maxTilt]="3.5">
          <div class="stat-label">Members</div>
          <div class="stat-value">{{ c.totalMembers }}</div>
          <div class="stat-sub">All active &amp; inactive</div>
        </div>
        <div class="stat-card" appVelocityTilt [maxTilt]="3.5">
          <div class="stat-label">Unpaid fines</div>
          <div class="stat-value">₹{{ c.unpaidFinesTotalAmount | number:'1.2-2' }}</div>
          <div class="stat-sub">{{ c.unpaidFinesCount }} open fine(s)</div>
        </div>
      </section>

      <!-- Row 1: Borrows Histogram + Most Borrowed Pie Chart -->
      <div class="charts-grid">
        <section class="card chart-card">
          <div class="card-head">
            <div>
              <h3>Borrows ({{ granularityLabel() }})</h3>
              <p class="muted">Loans issued per {{ granularityUnit() }} · Total {{ totalBorrows() }}</p>
            </div>
            <button type="button" class="mini-btn" (click)="exportCsv('/api/reports/borrows-per-month', 'borrows-per-month.csv', true, false)">
              Export CSV
            </button>
          </div>
          <div class="empty-state" *ngIf="borrowsPerMonth().length === 0">No borrows in this date range.</div>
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
              <h3>Most-borrowed titles (Top 10)</h3>
              <p class="muted">Share of borrows ({{ periodLabel() }})</p>
            </div>
            <div class="head-actions">
              <app-pill-select
                [options]="genreOptions()"
                [value]="category"
                (valueChange)="category = $event; loadMostBorrowed()"
                ariaLabel="Filter by genre" />
              <button type="button" class="mini-btn" (click)="exportCsv('/api/reports/most-borrowed', 'most-borrowed-titles.csv', true, true)">
                Export CSV
              </button>
            </div>
          </div>
          <div class="empty-state" *ngIf="mostBorrowed().length === 0">No borrows found for this period.</div>
          <div class="pie-wrap" *ngIf="mostBorrowed().length > 0">
            <svg class="pie-svg" viewBox="0 0 120 120" aria-label="Most borrowed titles pie chart">
              <circle cx="60" cy="60" r="44" fill="none" stroke="#ECEAE4" stroke-width="22"></circle>
              <circle
                *ngFor="let s of mostBorrowedSlices()"
                cx="60"
                cy="60"
                r="44"
                fill="none"
                [attr.stroke]="s.color"
                stroke-width="22"
                [attr.stroke-dasharray]="s.dashArray"
                [attr.stroke-dashoffset]="s.dashOffset"
                transform="rotate(-90 60 60)">
                <title>{{ s.label }}: {{ s.value }} ({{ s.percent | number:'1.0-1' }}%)</title>
              </circle>
              <text x="60" y="57" text-anchor="middle" class="pie-center-num">{{ totalMostBorrowed() }}</text>
              <text x="60" y="71" text-anchor="middle" class="pie-center-sub">borrows</text>
            </svg>
            <ul class="pie-legend">
              <li *ngFor="let s of mostBorrowedSlices()">
                <span class="swatch" [style.background]="s.color"></span>
                <span class="leg-label" [title]="s.label">{{ s.label }}</span>
                <span class="leg-val">{{ s.value }}</span>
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
              <h3>Fines collected ({{ granularityLabel() }})</h3>
              <p class="muted">Total paid (₹) per {{ granularityUnit() }} · Total ₹{{ totalFinesAmount() | number:'1.0-0' }}</p>
            </div>
            <button type="button" class="mini-btn" (click)="exportCsv('/api/reports/fines-collected-per-month', 'fines-collected-per-month.csv', false, false)">
              Export CSV
            </button>
          </div>
          <div class="empty-state" *ngIf="finesPerMonth().length === 0">No collected fines in this date range.</div>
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
              <h3>New members ({{ granularityLabel() }})</h3>
              <p class="muted">Registrations per {{ granularityUnit() }} · Total {{ totalNewMembers() }}</p>
            </div>
            <button type="button" class="mini-btn" (click)="exportCsv('/api/reports/new-members-per-month', 'new-members-per-month.csv', false, false)">
              Export CSV
            </button>
          </div>
          <div class="empty-state" *ngIf="newMembersPerMonth().length === 0">No new members in this date range.</div>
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
              <h3>Collection circulation mix</h3>
              <p class="muted">Available vs. on loan vs. overdue</p>
            </div>
          </div>
          <div class="pie-wrap">
            <svg class="pie-svg" viewBox="0 0 120 120" aria-label="Collection circulation pie chart">
              <circle cx="60" cy="60" r="44" fill="none" stroke="#ECEAE4" stroke-width="22"></circle>
              <circle
                *ngFor="let s of circulationSlices()"
                cx="60"
                cy="60"
                r="44"
                fill="none"
                [attr.stroke]="s.color"
                stroke-width="22"
                [attr.stroke-dasharray]="s.dashArray"
                [attr.stroke-dashoffset]="s.dashOffset"
                transform="rotate(-90 60 60)">
                <title>{{ s.label }}: {{ s.value }} ({{ s.percent | number:'1.0-1' }}%)</title>
              </circle>
              <text x="60" y="57" text-anchor="middle" class="pie-center-num">{{ counts()!.totalCopies }}</text>
              <text x="60" y="71" text-anchor="middle" class="pie-center-sub">copies</text>
            </svg>
            <ul class="pie-legend">
              <li *ngFor="let s of circulationSlices()">
                <span class="swatch" [style.background]="s.color"></span>
                <span class="leg-label">{{ s.label }}</span>
                <span class="leg-val">{{ s.value }}</span>
              </li>
            </ul>
          </div>
        </section>

        <section class="card chart-card">
          <div class="card-head">
            <div>
              <h3>Overdue by member</h3>
              <p class="muted">Open borrows past due date as of now</p>
            </div>
            <button type="button" class="mini-btn" (click)="exportCsv('/api/reports/overdue-by-member', 'overdue-by-member.csv', false, false, true)">
              Export CSV
            </button>
          </div>
          <div class="empty-state" *ngIf="overdueByMember().length === 0">No overdue borrows right now.</div>
          <table class="report-table" *ngIf="overdueByMember().length > 0">
            <thead>
              <tr>
                <th>Member</th>
                <th>ID</th>
                <th>Overdue</th>
                <th>Earliest due</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let row of overdueByMember()">
                <td>
                  <div class="name">{{ row.memberName }}</div>
                  <div class="muted small">{{ row.email }}</div>
                </td>
                <td class="mono">{{ row.membershipId }}</td>
                <td><span class="pill warn">{{ row.overdueCount }}</span></td>
                <td>{{ row.earliestDueOnUtc | date:'mediumDate' }}</td>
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
    .pie-wrap { display: flex; align-items: center; gap: 20px; min-height: 180px; }
    .pie-svg { width: 164px; height: 164px; flex-shrink: 0; }
    .pie-center-num { font-size: 18px; font-weight: 700; fill: var(--text-primary, #161614); }
    .pie-center-sub { font-size: 9px; fill: var(--text-muted, #78766E); }
    .pie-legend { list-style: none; margin: 0; padding: 0; flex: 1; display: flex; flex-direction: column; gap: 7px; max-height: 180px; overflow-y: auto; }
    .pie-legend li { display: flex; align-items: center; gap: 8px; font-size: 12.5px; }
    .swatch { width: 10px; height: 10px; border-radius: 3px; flex-shrink: 0; }
    .leg-label { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-primary, #161614); }
    .leg-val { font-weight: 700; color: var(--text-primary, #161614); }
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
      .filter-row { grid-template-columns: 1fr 1fr; }
    }
  `]
})
export class ReportsComponent implements OnInit {
  private static readonly CIRCUMFERENCE = 2 * Math.PI * 44;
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
  readonly genres = signal<string[]>(['Fiction', 'Non-Fiction', 'Technology', 'Science', 'History', 'Arts', 'Biography']);
  readonly genreOptions = computed<PillSelectOption[]>(() => [
    { value: '', label: 'All genres' },
    ...this.genres().map(g => ({ value: g, label: g }))
  ]);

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
      { label: 'Available / other', value: availableOrOther, color: '#2E6F52' },
      { label: 'On loan (on time)', value: onLoanOnTime, color: '#A5C98E' },
      { label: 'Overdue borrows', value: c.overdueBorrows, color: '#D48D52' }
    ].filter(x => x.value > 0));
  });

  constructor(private http: HttpClient) {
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

  private buildPieSlices(items: { label: string; value: number; color: string }[]): PieSlice[] {
    const total = items.reduce((s, i) => s + i.value, 0);
    if (total <= 0) return [];
    let offset = 0;
    return items.map((item) => {
      const fraction = item.value / total;
      const len = fraction * ReportsComponent.CIRCUMFERENCE;
      const slice: PieSlice = {
        label: item.label,
        value: item.value,
        percent: fraction * 100,
        color: item.color,
        dashArray: `${len} ${ReportsComponent.CIRCUMFERENCE}`,
        dashOffset: -offset
      };
      offset += len;
      return slice;
    });
  }
}
