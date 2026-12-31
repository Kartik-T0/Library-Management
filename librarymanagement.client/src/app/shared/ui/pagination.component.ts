import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';

const ROWS_PER_PAGE_KEY = 'lm_rows_per_page';

export function getSavedPageSize(fallback = 10): number {
  try {
    const raw = localStorage.getItem(ROWS_PER_PAGE_KEY);
    const parsed = raw ? Number(raw) : NaN;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  } catch {
    return fallback;
  }
}

@Component({
  selector: 'app-pagination',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="pagination-bar" *ngIf="totalCount > 0">
      <div class="page-jump">
        <span>Showing page</span>
        <input
          type="number"
          class="page-input"
          [min]="1"
          [max]="totalPages()"
          [ngModel]="page"
          (keydown.enter)="jumpToPage($any($event.target).value)"
          (blur)="jumpToPage($any($event.target).value)" />
        <span>of {{ totalPages() }}</span>
      </div>

      <div class="page-controls">
        <button
          type="button"
          class="nav-btn"
          [disabled]="page <= 1"
          (click)="goTo(1)"
          aria-label="First page">
          &laquo;
        </button>
        <button
          type="button"
          class="nav-btn"
          [disabled]="page <= 1"
          (click)="goTo(page - 1)"
          aria-label="Previous page">
          &lsaquo;
        </button>

        <ng-container *ngFor="let item of pageItems()">
          <span *ngIf="item === '...'" class="ellipsis">...</span>
          <button
            *ngIf="item !== '...'"
            type="button"
            class="page-num"
            [class.active]="item === page"
            (click)="goTo(+item)">
            {{ item }}
          </button>
        </ng-container>

        <button
          type="button"
          class="nav-btn"
          [disabled]="page >= totalPages()"
          (click)="goTo(page + 1)"
          aria-label="Next page">
          &rsaquo;
        </button>
        <button
          type="button"
          class="nav-btn"
          [disabled]="page >= totalPages()"
          (click)="goTo(totalPages())"
          aria-label="Last page">
          &raquo;
        </button>
      </div>

      <div class="rows-per-page">
        <span>Rows per page</span>
        <select
          class="rows-select"
          [ngModel]="pageSize"
          (ngModelChange)="changePageSize(+$event)">
          <option *ngFor="let opt of pageSizeOptions" [value]="opt">{{ opt }}</option>
        </select>
      </div>
    </div>
  `,
  styles: [`
    .pagination-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
      padding: 12px 18px;
      margin-top: 16px;
      border-radius: 14px;
      background: var(--bg-surface, #161614);
      border: 1px solid var(--border-color, rgba(255, 255, 255, 0.1));
      color: var(--text-muted, #9a9890);
      font-size: 13px;
    }
    .page-jump, .rows-per-page {
      display: flex;
      align-items: center;
      gap: 8px;
      white-space: nowrap;
    }
    .page-input {
      width: 44px;
      height: 32px;
      padding: 0 6px;
      text-align: center;
      border-radius: 8px;
      border: 1px solid var(--border-color, rgba(255, 255, 255, 0.14));
      background: transparent;
      color: var(--text-primary, #f5f5f0);
      font-size: 13px;
      font-weight: 600;
      -moz-appearance: textfield;
    }
    .page-input::-webkit-outer-spin-button,
    .page-input::-webkit-inner-spin-button {
      -webkit-appearance: none;
      margin: 0;
    }
    .rows-select {
      height: 32px;
      padding: 0 10px;
      border-radius: 8px;
      border: 1px solid var(--border-color, rgba(255, 255, 255, 0.14));
      background: var(--bg-surface, #161614);
      color: var(--text-primary, #f5f5f0);
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .page-controls {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .nav-btn, .page-num {
      min-width: 32px;
      height: 32px;
      padding: 0 8px;
      border-radius: 8px;
      border: 1px solid transparent;
      background: transparent;
      color: var(--text-muted, #9a9890);
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: background 0.15s, color 0.15s, border-color 0.15s;
    }
    .nav-btn {
      border-color: var(--border-color, rgba(255, 255, 255, 0.14));
    }
    .nav-btn:hover:not(:disabled), .page-num:hover:not(.active) {
      background: rgba(255, 255, 255, 0.06);
      color: var(--text-primary, #f5f5f0);
    }
    .nav-btn:disabled {
      opacity: 0.35;
      cursor: not-allowed;
    }
    .page-num.active {
      background: rgba(255, 255, 255, 0.1);
      color: var(--text-primary, #f5f5f0);
      font-weight: 600;
    }
    .ellipsis {
      padding: 0 6px;
      color: var(--text-muted, #9a9890);
      user-select: none;
    }
    @media (max-width: 680px) {
      .pagination-bar {
        justify-content: center;
      }
    }
  `]
})
export class PaginationComponent {
  @Input() page = 1;
  @Input() pageSize = 10;
  @Input() totalCount = 0;
  @Input() pageSizeOptions: number[] = [10, 20, 30, 50];

  @Output() pageChange = new EventEmitter<number>();
  @Output() pageSizeChange = new EventEmitter<number>();

  totalPages(): number {
    return Math.max(1, Math.ceil(this.totalCount / Math.max(1, this.pageSize)));
  }

  pageItems(): (number | '...')[] {
    const total = this.totalPages();
    const current = Math.min(Math.max(1, this.page), total);

    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }

    const items: (number | '...')[] = [];
    if (current <= 3) {
      items.push(1, 2, 3, '...', total - 2, total - 1, total);
    } else if (current >= total - 2) {
      items.push(1, 2, 3, '...', total - 2, total - 1, total);
    } else {
      items.push(1, '...', current - 1, current, current + 1, '...', total);
    }
    return items;
  }

  goTo(target: number): void {
    const total = this.totalPages();
    const clamped = Math.min(Math.max(1, Math.floor(target)), total);
    if (clamped !== this.page) {
      this.pageChange.emit(clamped);
    }
  }

  jumpToPage(raw: string | number): void {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    this.goTo(parsed);
  }

  changePageSize(nextSize: number): void {
    if (nextSize > 0 && nextSize !== this.pageSize) {
      try {
        localStorage.setItem(ROWS_PER_PAGE_KEY, String(nextSize));
      } catch {}
      this.pageSizeChange.emit(nextSize);
    }
  }
}
