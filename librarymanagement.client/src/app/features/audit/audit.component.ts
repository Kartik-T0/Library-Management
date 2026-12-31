import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { ThemeService } from '../../core/services/theme.service';
import { PillSelectComponent, PillSelectOption } from '../../shared/ui/pill-select.component';
import { PaginationComponent, getSavedPageSize } from '../../shared/ui/pagination.component';

interface AuditEntry {
  id: string;
  userId: string | null;
  userName: string;
  action: 'Created' | 'Updated' | 'Deleted' | 'Exported';
  entityType: string;
  entityId: string;
  changedOnUtc: string;
  changesJson: string | null;
  previousHash: string;
  entryHash: string;
}

interface AuditUserOption {
  userId: string;
  userName: string;
}

interface AuditEntityOption {
  entityType: string;
  entityId: string;
  label: string;
}

interface AuditFilterOptions {
  users: AuditUserOption[];
  entities: AuditEntityOption[];
}

interface PagedAuditResponse {
  items: AuditEntry[];
  page: number;
  pageSize: number;
  totalCount: number;
}

@Component({
  selector: 'app-audit',
  standalone: true,
  imports: [CommonModule, FormsModule, PillSelectComponent, PaginationComponent],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <div class="eyebrow"><span class="dot"></span> {{ themeService.t('Security & compliance', 'सुरक्षा और अनुपालन') }}</div>
          <h1>{{ themeService.t('Audit log', 'ऑडिट लॉग') }}</h1>
          <p class="subtitle">{{ themeService.t('Tamper-evident record of all committed tenant changes and exports.', 'सभी परिवर्तनों और निर्यात का सुरक्षित रिकॉर्ड।') }}</p>
        </div>
        <button class="primary-btn" type="button" (click)="exportCsv()" [disabled]="exporting()">
          {{ exporting() ? themeService.t('Exporting...', 'निर्यात हो रहा है...') : themeService.t('Export CSV', 'CSV निर्यात करें') }}
        </button>
      </div>

      <section class="card filter-card">
        <div class="filter-grid">
          <div class="filter-field">
            <span class="filter-label">{{ themeService.t('Entity type', 'इकाई प्रकार') }}</span>
            <app-pill-select
              [options]="entityTypeSelectOptions"
              [value]="entityType()"
              (valueChange)="onEntityTypeChange($event)"
              [placeholder]="themeService.t('All entities', 'सभी इकाइयाँ')"
              searchPlaceholder="Search entity type..."
              [fullWidth]="true"
              [fieldStyle]="true"
              [searchable]="true"
              [clearable]="true"
              ariaLabel="Filter by entity type" />
          </div>

          <div class="filter-field">
            <span class="filter-label">{{ themeService.t('Action', 'कार्रवाई') }}</span>
            <app-pill-select
              [options]="actionSelectOptions"
              [value]="action()"
              (valueChange)="action.set($event)"
              [placeholder]="themeService.t('All actions', 'सभी कार्रवाइयाँ')"
              searchPlaceholder="Search action..."
              [fullWidth]="true"
              [fieldStyle]="true"
              [searchable]="true"
              [clearable]="true"
              ariaLabel="Filter by action" />
          </div>

          <div class="filter-field">
            <span class="filter-label">{{ themeService.t('Entity', 'इकाई') }}</span>
            <app-pill-select
              [options]="entitySelectOptions()"
              [value]="entityId()"
              (valueChange)="entityId.set($event)"
              [placeholder]="themeService.t('All entities', 'सभी इकाइयाँ')"
              searchPlaceholder="Search entity..."
              [fullWidth]="true"
              [fieldStyle]="true"
              [searchable]="true"
              [clearable]="true"
              ariaLabel="Filter by entity" />
          </div>

          <div class="filter-field">
            <span class="filter-label">{{ themeService.t('User', 'उपयोगकर्ता') }}</span>
            <app-pill-select
              [options]="userSelectOptions()"
              [value]="userId()"
              (valueChange)="userId.set($event)"
              [placeholder]="themeService.t('All users', 'सभी उपयोगकर्ता')"
              searchPlaceholder="Search user..."
              [fullWidth]="true"
              [fieldStyle]="true"
              [searchable]="true"
              [clearable]="true"
              ariaLabel="Filter by user" />
          </div>
        </div>

        <div class="month-range-box">
          <div class="duration-head">
            <span>Date range (12 months)</span>
            <span class="duration-badge">{{ rangeLabel() }}</span>
          </div>
          <div class="duration-slider-wrap">
            <div class="duration-track">
              <div
                class="duration-fill"
                [style.left.%]="(startMonthIdx / 11) * 100"
                [style.width.%]="((endMonthIdx - startMonthIdx) / 11) * 100">
              </div>
            </div>
            <div class="duration-thumb" [style.left.%]="(startMonthIdx / 11) * 100"></div>
            <div class="duration-thumb" [style.left.%]="(endMonthIdx / 11) * 100"></div>
            <input
              type="range"
              min="0"
              max="11"
              step="1"
              [ngModel]="startMonthIdx"
              (ngModelChange)="onStartChange($event)"
              name="startMonthIdx"
              class="duration-range dual-range"
              [style.zIndex]="startMonthIdx >= 10 ? 4 : 2"
              aria-label="Start month" />
            <input
              type="range"
              min="0"
              max="11"
              step="1"
              [ngModel]="endMonthIdx"
              (ngModelChange)="onEndChange($event)"
              name="endMonthIdx"
              class="duration-range dual-range"
              style="z-index: 3"
              aria-label="End month" />
          </div>
          <div class="duration-ticks">
            <span
              *ngFor="let m of months; let i = index"
              [style.left.%]="(i / 11) * 100"
              [class.active]="i >= startMonthIdx && i <= endMonthIdx"
              (click)="selectSingleMonth(i)">
              {{ m.shortLabel }}
            </span>
          </div>
        </div>

        <div class="filter-actions">
          <button class="mini-btn" type="button" (click)="clearFilters()">{{ themeService.t('Clear', 'साफ़ करें') }}</button>
          <button class="primary-btn" type="button" (click)="applyFilters()">{{ themeService.t('Apply filters', 'फ़िल्टर लागू करें') }}</button>
        </div>
      </section>

      <div class="alert error" *ngIf="error()">{{ error() }}</div>

      <section class="card table-card">
        <div *ngIf="loading()" class="empty-state">{{ themeService.t('Loading audit records...', 'ऑडिट रिकॉर्ड लोड हो रहे हैं...') }}</div>

        <div *ngIf="!loading() && items().length === 0" class="empty-state">
          {{ themeService.t('No audit records match the selected filters.', 'चयनित फ़िल्टर से कोई रिकॉर्ड मेल नहीं खाया।') }}
        </div>

        <div class="table-wrap" *ngIf="!loading() && items().length > 0">
          <table class="resp-table">
            <thead>
              <tr>
                <th>Timestamp (UTC)</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Entity</th>
                <th>Summary</th>
                <th>Hash</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let row of items()">
                <td data-label="Timestamp" class="mono">{{ row.changedOnUtc | date:'yyyy-MM-dd HH:mm:ss' : 'UTC' }}</td>
                <td data-label="Actor">
                  <div>
                    <div class="actor-name">{{ row.userName }}</div>
                    <div class="t-sub mono" *ngIf="row.userId">{{ row.userId | slice:0:8 }}…</div>
                  </div>
                </td>
                <td data-label="Action">
                  <span class="action-pill" [class]="row.action.toLowerCase()">{{ row.action }}</span>
                </td>
                <td data-label="Entity">
                  <div>
                    <div class="t-title">{{ row.entityType }}</div>
                    <div class="t-sub mono break-cell">{{ row.entityId }}</div>
                  </div>
                </td>
                <td data-label="Summary" class="changes-cell">{{ summarize(row.changesJson) }}</td>
                <td data-label="Hash" class="mono hash-cell" [title]="row.entryHash">{{ row.entryHash | slice:0:10 }}…</td>
                <td class="actions">
                  <button class="mini-btn" type="button" (click)="selected.set(row)">Inspect</button>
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
          (pageChange)="goPage($event)"
          (pageSizeChange)="onPageSizeChange($event)" />
      </section>

      <div class="modal-backdrop" *ngIf="selected()" (click)="selected.set(null)">
        <div class="modal-card" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <div>
              <h3>Audit Entry Details</h3>
              <p class="t-sub mono">{{ selected()!.id }}</p>
            </div>
            <button class="close-btn" type="button" (click)="selected.set(null)">✕</button>
          </div>

          <div class="detail-grid">
            <div class="detail-item">
              <div class="detail-label">Actor</div>
              <div class="detail-value">{{ selected()!.userName }}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">Action</div>
              <div class="detail-value">{{ selected()!.action }}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">Entity</div>
              <div class="detail-value">{{ selected()!.entityType }} ({{ selected()!.entityId }})</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">Changed On (UTC)</div>
              <div class="detail-value mono">{{ selected()!.changedOnUtc }}</div>
            </div>
          </div>

          <div class="detail-block">
            <div class="detail-label">Changes JSON</div>
            <pre class="json-pre">{{ formatJson(selected()!.changesJson) }}</pre>
          </div>

          <div class="detail-block">
            <div class="detail-label">Tamper-Evident Hash Chain (SHA-256)</div>
            <div class="hash-box mono">
              <div><strong>Prev:</strong> {{ selected()!.previousHash || '(genesis)' }}</div>
              <div><strong>Hash:</strong> {{ selected()!.entryHash }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .page { padding: 26px 32px 40px; }
    .page-header { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; margin-bottom: 18px; flex-wrap: wrap; }
    .eyebrow { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: #A67C3E; margin-bottom: 6px; }
    .dot { width: 6px; height: 6px; border-radius: 50%; background: #C59B57; }
    h1 { margin: 0; font-size: 28px; font-weight: 700; letter-spacing: -0.02em; }
    .subtitle { margin: 4px 0 0; font-size: 13.5px; color: var(--text-muted); }
    .primary-btn { padding: 9px 16px; border-radius: 10px; font-size: 13px; font-weight: 600; cursor: pointer; }
    .card { background: var(--bg-card, #fff); border: 1px solid var(--border-color, #ECEAE4); border-radius: 14px; padding: 18px 20px; margin-bottom: 16px; }
    .filter-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; align-items: end; }
    .filter-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
    .filter-label { font-size: 12px; font-weight: 600; color: var(--text-primary); padding-left: 12px; line-height: 1.25; }
    .month-range-box { display: flex; flex-direction: column; gap: 7px; padding: 10px 12px; margin-top: 12px; border-radius: 10px; background: var(--bg-surface); border: 1px solid var(--border-color); }
    .duration-head { display: flex; justify-content: space-between; align-items: center; font-size: 12px; font-weight: 600; color: var(--text-muted); }
    .duration-badge { background: #122B22; color: #D9F2B4; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1); }
    .duration-slider-wrap { position: relative; height: 20px; margin: 2px 12px 0; display: flex; align-items: center; }
    .duration-track { position: relative; width: 100%; height: 7px; border-radius: 999px; background: var(--border-color, #E2DFD7); overflow: hidden; }
    .duration-fill { position: absolute; top: 0; bottom: 0; border-radius: 999px; background: linear-gradient(90deg, #2E6F52 0%, #A5C98E 100%); transition: left 0.24s cubic-bezier(0.22, 1, 0.36, 1), width 0.24s cubic-bezier(0.22, 1, 0.36, 1); }
    .duration-thumb { position: absolute; top: 50%; width: 16px; height: 16px; box-sizing: border-box; border-radius: 50%; background: #122B22; border: 2px solid #D9F2B4; box-shadow: 0 2px 8px rgba(18, 43, 34, 0.35); transform: translate(-50%, -50%); transition: left 0.24s cubic-bezier(0.22, 1, 0.36, 1), transform 0.16s ease, box-shadow 0.16s ease; pointer-events: none; z-index: 5; }
    .duration-slider-wrap:hover .duration-thumb { transform: translate(-50%, -50%) scale(1.18); box-shadow: 0 0 0 5px rgba(165, 201, 142, 0.28); }
    .duration-range.dual-range { position: absolute; top: 0; bottom: 0; left: -10px; width: calc(100% + 20px); height: 100%; margin: 0; background: transparent !important; border: none !important; box-shadow: none !important; pointer-events: none; -webkit-appearance: none; appearance: none; }
    .duration-range.dual-range::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 20px; height: 20px; border-radius: 50%; pointer-events: auto; cursor: grab; opacity: 0; }
    .duration-range.dual-range::-moz-range-thumb { width: 20px; height: 20px; border-radius: 50%; border: none; pointer-events: auto; cursor: grab; opacity: 0; }
    .duration-ticks { position: relative; height: 15px; margin: 0 12px; font-size: 10px; color: var(--text-muted, #78766E); }
    .duration-ticks span { position: absolute; top: 0; transform: translateX(-50%); text-align: center; white-space: nowrap; cursor: pointer; transition: color 0.18s ease, font-weight 0.18s ease; user-select: none; }
    .duration-ticks span.active { color: #2E6F52; font-weight: 700; }
    :host-context([data-theme="dark"]) .duration-ticks span.active { color: #9FD6AC; }
    .filter-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 14px; }
    .mini-btn, .page-btn, .close-btn { border: 1px solid var(--border-color); background: var(--bg-surface); color: var(--text-primary); border-radius: 8px; padding: 6px 12px; font-size: 12.5px; font-weight: 600; cursor: pointer; }
    .page-btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 11px 10px; border-bottom: 1px solid var(--border-color); vertical-align: top; }
    th { font-size: 11.5px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-muted); }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; }
    .t-title { font-weight: 600; }
    .t-sub { font-size: 11.5px; color: var(--text-muted); }
    .actor-name { font-weight: 600; }
    .changes-cell { max-width: 300px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--text-muted); }
    .hash-cell { color: var(--accent-gold, #A67C3E); }
    .right { text-align: right; }
    .action-pill { display: inline-block; padding: 3px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 600; }
    .action-pill.created { background: rgba(46, 111, 82, 0.16); color: #2E6F52; }
    .action-pill.updated { background: rgba(217, 179, 118, 0.22); color: #A67C3E; }
    .action-pill.deleted { background: rgba(220, 38, 38, 0.16); color: #DC2626; }
    .action-pill.exported { background: rgba(59, 130, 246, 0.16); color: #2563EB; }
    .pager { display: flex; justify-content: space-between; align-items: center; padding-top: 14px; }
    .pager-btns { display: flex; gap: 8px; }
    .empty-state { text-align: center; padding: 28px; border-radius: 10px; background: var(--bg-surface); color: var(--text-muted); font-size: 13.5px; }
    .alert.error { padding: 10px 14px; border-radius: 10px; background: #FCECE8; color: #B42318; margin-bottom: 14px; font-size: 13px; }
    .modal-backdrop { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.55); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; z-index: 60; padding: 20px; }
    .modal-card { width: 100%; max-width: 640px; max-height: 85vh; overflow-y: auto; background: var(--bg-card, #fff); border: 1px solid var(--border-color); border-radius: 16px; padding: 22px 24px; }
    .modal-head { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 16px; }
    .modal-head h3 { margin: 0 0 2px; }
    .detail-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 14px; }
    .detail-item { background: var(--bg-surface); border: 1px solid var(--border-color); border-radius: 10px; padding: 10px 12px; }
    .detail-label { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-muted); margin-bottom: 4px; }
    .detail-value { font-size: 13px; font-weight: 600; word-break: break-all; }
    .detail-block { margin-top: 12px; }
    .json-pre { background: var(--bg-surface); border: 1px solid var(--border-color); border-radius: 10px; padding: 12px; font-size: 12px; overflow-x: auto; margin: 0; }
    .hash-box { background: var(--bg-surface); border: 1px solid var(--border-color); border-radius: 10px; padding: 10px 12px; word-break: break-all; display: flex; flex-direction: column; gap: 4px; }
    @media (max-width: 820px) {
      .filter-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .changes-cell { max-width: none; white-space: normal; }
    }
    @media (max-width: 480px) {
      .filter-grid { grid-template-columns: 1fr; }
      .filter-actions { justify-content: stretch; }
      .filter-actions button { flex: 1; }
    }
  `]
})
export class AuditComponent implements OnInit {
  readonly items = signal<AuditEntry[]>([]);
  readonly loading = signal(false);
  readonly exporting = signal(false);
  readonly error = signal<string | null>(null);
  readonly page = signal(1);
  readonly pageSize = signal(getSavedPageSize(10));
  readonly totalCount = signal(0);
  readonly selected = signal<AuditEntry | null>(null);
  readonly userOptions = signal<AuditUserOption[]>([]);
  readonly entityOptions = signal<AuditEntityOption[]>([]);

  readonly entityType = signal('');
  readonly action = signal('');
  readonly entityId = signal('');
  readonly userId = signal('');

  readonly entityTypeSelectOptions: PillSelectOption[] = [
    { value: 'Book', label: 'Book' },
    { value: 'BookCopy', label: 'BookCopy' },
    { value: 'Member', label: 'Member' },
    { value: 'Loan', label: 'Loan' },
    { value: 'Hold', label: 'Hold' },
    { value: 'Fine', label: 'Fine' },
    { value: 'CirculationPolicy', label: 'CirculationPolicy' },
    { value: 'Announcement', label: 'Announcement' },
    { value: 'Notice', label: 'Notice' },
    { value: 'RenewalRequest', label: 'RenewalRequest' },
    { value: 'AuditLog', label: 'AuditLog' }
  ];

  readonly actionSelectOptions: PillSelectOption[] = [
    { value: 'Created', label: 'Created' },
    { value: 'Updated', label: 'Updated' },
    { value: 'Deleted', label: 'Deleted' },
    { value: 'Exported', label: 'Exported' }
  ];

  readonly entitySelectOptions = computed<PillSelectOption[]>(() => {
    const type = this.entityType();
    return this.filteredEntityOptions().map(e => ({
      value: e.entityId,
      label: type ? e.label : `${e.entityType}: ${e.label}`
    }));
  });

  readonly userSelectOptions = computed<PillSelectOption[]>(() =>
    this.userOptions().map(u => ({ value: u.userId, label: u.userName }))
  );

  readonly months = AuditComponent.buildLast12Months();
  startMonthIdx = 0;
  endMonthIdx = 11;
  private rangeActive = false;

  constructor(private http: HttpClient, public themeService: ThemeService) {}

  ngOnInit(): void {
    this.loadOptions();
    this.load();
  }

  filteredEntityOptions(): AuditEntityOption[] {
    const all = this.entityOptions();
    const type = this.entityType();
    return type ? all.filter(e => e.entityType === type) : all;
  }

  onEntityTypeChange(nextType: string): void {
    this.entityType.set(nextType);
    const currentEntityId = this.entityId();
    if (currentEntityId && nextType) {
      const stillValid = this.entityOptions().some(e => e.entityId === currentEntityId && e.entityType === nextType);
      if (!stillValid) this.entityId.set('');
    }
  }

  private loadOptions(): void {
    this.http.get<AuditFilterOptions>('/api/audit/options').subscribe({
      next: (res) => {
        this.userOptions.set(res.users);
        this.entityOptions.set(res.entities);
      }
    });
  }

  onStartChange(val: number): void {
    const next = Number(val);
    this.startMonthIdx = Math.min(next, this.endMonthIdx);
    this.rangeActive = true;
  }

  onEndChange(val: number): void {
    const next = Number(val);
    this.endMonthIdx = Math.max(next, this.startMonthIdx);
    this.rangeActive = true;
  }

  selectSingleMonth(idx: number): void {
    this.startMonthIdx = idx;
    this.endMonthIdx = idx;
    this.rangeActive = true;
  }

  rangeLabel(): string {
    if (!this.rangeActive && this.startMonthIdx === 0 && this.endMonthIdx === 11) {
      return 'All 12 months';
    }
    const start = this.months[this.startMonthIdx];
    const end = this.months[this.endMonthIdx];
    return start.fullLabel === end.fullLabel ? start.fullLabel : `${start.fullLabel} – ${end.fullLabel}`;
  }

  totalPages(): number {
    return Math.max(1, Math.ceil(this.totalCount() / this.pageSize()));
  }

  applyFilters(): void {
    this.page.set(1);
    this.load();
  }

  clearFilters(): void {
    this.entityType.set('');
    this.action.set('');
    this.entityId.set('');
    this.userId.set('');
    this.startMonthIdx = 0;
    this.endMonthIdx = 11;
    this.rangeActive = false;
    this.page.set(1);
    this.load();
  }

  onPageSizeChange(nextSize: number): void {
    this.pageSize.set(nextSize);
    this.page.set(1);
    this.load();
  }

  goPage(next: number): void {
    this.page.set(next);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);

    this.http.get<PagedAuditResponse>('/api/audit', { params: this.buildParams(true) }).subscribe({
      next: (res) => {
        this.items.set(res.items);
        this.totalCount.set(res.totalCount);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.detail || err?.error?.error || 'Failed to load audit log.');
        this.loading.set(false);
      }
    });
  }

  exportCsv(): void {
    this.exporting.set(true);
    this.error.set(null);

    const params = this.buildParams(false).set('format', 'csv');
    this.http.get('/api/audit', { params, responseType: 'blob' }).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'audit-log.csv';
        a.click();
        URL.revokeObjectURL(url);
        this.exporting.set(false);
        this.load();
      },
      error: (err) => {
        this.error.set(err?.error?.detail || 'Failed to export audit log.');
        this.exporting.set(false);
      }
    });
  }

  summarize(json: string | null): string {
    if (!json) return '—';
    try {
      const parsed = JSON.parse(json) as Record<string, unknown>;
      const keys = Object.keys(parsed);
      return keys.length ? keys.join(', ') : '—';
    } catch {
      return json;
    }
  }

  formatJson(json: string | null): string {
    if (!json) return '{}';
    try {
      return JSON.stringify(JSON.parse(json), null, 2);
    } catch {
      return json;
    }
  }

  private buildParams(includePaging: boolean): HttpParams {
    let params = new HttpParams();
    if (this.entityType()) params = params.set('entityType', this.entityType());
    if (this.action()) params = params.set('action', this.action());
    if (this.entityId().trim()) params = params.set('entityId', this.entityId().trim());
    if (this.userId().trim()) params = params.set('userId', this.userId().trim());
    if (this.rangeActive || this.startMonthIdx > 0 || this.endMonthIdx < 11) {
      params = params
        .set('from', this.months[this.startMonthIdx].fromDate)
        .set('to', this.months[this.endMonthIdx].toDate);
    }
    if (includePaging) {
      params = params.set('page', String(this.page())).set('pageSize', String(this.pageSize()));
    }
    return params;
  }

  private static buildLast12Months(): { shortLabel: string; fullLabel: string; fromDate: string; toDate: string }[] {
    const now = new Date();
    const list: { shortLabel: string; fullLabel: string; fromDate: string; toDate: string }[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const y = d.getFullYear();
      const m = d.getMonth();
      const lastDay = new Date(y, m + 1, 0).getDate();
      const mm = String(m + 1).padStart(2, '0');
      const shortLabel = d.toLocaleString('en-US', { month: 'short' });
      const fullLabel = `${shortLabel} ${y}`;
      list.push({
        shortLabel,
        fullLabel,
        fromDate: `${y}-${mm}-01`,
        toDate: `${y}-${mm}-${String(lastDay).padStart(2, '0')}`
      });
    }
    return list;
  }
}
