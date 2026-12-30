import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';

export type SkeletonShape = 'rows' | 'cards' | 'table' | 'form';

@Component({
  selector: 'app-skeleton',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="sk-wrap" [ngSwitch]="shape" aria-busy="true" aria-label="Loading">
      <!-- Cards grid -->
      <div *ngSwitchCase="'cards'" class="sk-cards">
        <div class="sk-card shimmer" *ngFor="let _ of items()"></div>
      </div>

      <!-- Table skeleton -->
      <div *ngSwitchCase="'table'" class="sk-table">
        <div class="sk-table-head">
          <div class="sk-cell shimmer" *ngFor="let _ of cols()"></div>
        </div>
        <div class="sk-table-row" *ngFor="let _ of items()">
          <div class="sk-cell shimmer" *ngFor="let _ of cols()"></div>
        </div>
      </div>

      <!-- Form skeleton -->
      <div *ngSwitchCase="'form'" class="sk-form">
        <div class="sk-field" *ngFor="let _ of items()">
          <div class="sk-label shimmer"></div>
          <div class="sk-input shimmer"></div>
        </div>
      </div>

      <!-- Default: rows -->
      <div *ngSwitchDefault class="sk-rows">
        <div class="sk-row shimmer" *ngFor="let _ of items()"></div>
      </div>
    </div>
  `,
  styles: [`
    .sk-wrap { width: 100%; }
    .shimmer {
      background: linear-gradient(90deg, var(--bg-surface, #F1EFEA) 25%, var(--bg-hover, #E6E2D8) 50%, var(--bg-surface, #F1EFEA) 75%);
      background-size: 200% 100%;
      animation: sk-shimmer 1.35s ease-in-out infinite;
      border-radius: 10px;
    }
    @keyframes sk-shimmer {
      0% { background-position: 200% 0; }
      100% { background-position: -200% 0; }
    }
    .sk-rows { display: flex; flex-direction: column; gap: 10px; }
    .sk-row { height: 44px; width: 100%; }
    .sk-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 16px; }
    .sk-card { height: 112px; border-radius: 14px; }
    .sk-table { display: flex; flex-direction: column; gap: 8px; }
    .sk-table-head, .sk-table-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(70px, 1fr)); gap: 12px; }
    .sk-table-head .sk-cell { height: 18px; border-radius: 6px; opacity: 0.75; }
    .sk-table-row .sk-cell { height: 34px; border-radius: 8px; }
    .sk-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    .sk-field { display: flex; flex-direction: column; gap: 6px; }
    .sk-label { height: 12px; width: 42%; border-radius: 5px; }
    .sk-input { height: 36px; width: 100%; border-radius: 9px; }
  `]
})
export class SkeletonComponent {
  @Input() shape: SkeletonShape = 'rows';
  @Input() count = 3;
  @Input() columns = 5;

  items(): number[] {
    return Array.from({ length: Math.max(1, this.count) }, (_, i) => i);
  }

  cols(): number[] {
    return Array.from({ length: Math.max(1, this.columns) }, (_, i) => i);
  }
}
