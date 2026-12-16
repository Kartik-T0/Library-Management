import { Component, EventEmitter, Input, OnDestroy, Output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-hold-button',
  standalone: true,
  imports: [CommonModule],
  template: `
    <button
      type="button"
      class="hold-btn"
      [class.holding]="holding()"
      [class.confirmed]="confirmed()"
      (mousedown)="startHold()"
      (touchstart)="startHold()"
      (mouseup)="cancelHold()"
      (mouseleave)="cancelHold()"
      (touchend)="cancelHold()">
      <span class="fill" [style.transform]="'scaleX(' + progress() + ')'"></span>
      <span class="label">
        {{ confirmed() ? confirmedLabel : (holding() ? 'Hold...' : label) }}
      </span>
    </button>
  `,
  styles: [`
    .hold-btn {
      position: relative;
      overflow: hidden;
      border: 1px solid #F2C6BC;
      background: #FFF6F4;
      color: #B42318;
      border-radius: 8px;
      padding: 6px 12px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      user-select: none;
      transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s;
    }
    .hold-btn.holding {
      transform: scale(0.97);
    }
    .hold-btn.confirmed {
      border-color: #A7F3D0;
      background: #ECFDF5;
      color: #047857;
    }
    .fill {
      position: absolute;
      inset: 0;
      background: rgba(220, 38, 38, 0.16);
      transform-origin: left center;
      transition: transform 0.04s linear;
      pointer-events: none;
    }
    .hold-btn.confirmed .fill {
      background: rgba(16, 185, 129, 0.18);
    }
    .label {
      position: relative;
      z-index: 1;
    }
  `]
})
export class HoldButtonComponent implements OnDestroy {
  @Input() label = 'Hold to return';
  @Input() confirmedLabel = '✓ Returned';
  @Input() durationMs = 900;
  @Output() confirmedAction = new EventEmitter<void>();

  readonly holding = signal(false);
  readonly confirmed = signal(false);
  readonly progress = signal(0);

  private rafId: number | null = null;
  private startTime = 0;

  startHold(): void {
    if (this.confirmed()) return;
    this.holding.set(true);
    this.startTime = performance.now();
    const tick = (now: number) => {
      const pct = Math.min(1, (now - this.startTime) / this.durationMs);
      this.progress.set(pct);
      if (pct >= 1) {
        this.holding.set(false);
        this.confirmed.set(true);
        this.confirmedAction.emit();
        return;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  cancelHold(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (!this.confirmed()) {
      this.holding.set(false);
      this.progress.set(0);
    }
  }

  ngOnDestroy(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }
}
