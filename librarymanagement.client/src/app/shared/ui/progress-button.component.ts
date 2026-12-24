import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MagneticDirective } from './magnetic.directive';

@Component({
  selector: 'app-progress-button',
  standalone: true,
  imports: [CommonModule, MagneticDirective],
  template: `
    <button
      type="button"
      appMagnetic
      class="prog-btn"
      [class.loading]="state() === 'loading'"
      [class.done]="state() === 'done'"
      (click)="trigger()">
      <span class="content" *ngIf="state() === 'idle'">{{ label }}</span>
      <span class="content spinner-wrap" *ngIf="state() === 'loading'">
        <span class="spinner"></span>
        <span>Processing...</span>
      </span>
      <span class="content" *ngIf="state() === 'done'">✓ {{ doneLabel }}</span>
    </button>
  `,
  styles: [`
    .prog-btn {
      background: #D9F2B4;
      color: #122B22;
      border: none;
      border-radius: 999px;
      padding: 10px 20px;
      min-width: 158px;
      font-size: 13.5px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: background 0.25s ease, color 0.25s ease, min-width 0.3s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.25s ease;
    }
    .prog-btn:hover {
      box-shadow: 0 8px 20px rgba(217, 242, 180, 0.28);
    }
    .prog-btn.loading {
      background: #C4E895;
      min-width: 146px;
    }
    .prog-btn.done {
      background: #A7F3D0;
      color: #064E3B;
    }
    .spinner-wrap {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    .spinner {
      width: 14px;
      height: 14px;
      border: 2px solid rgba(18, 43, 34, 0.25);
      border-top-color: #122B22;
      border-radius: 50%;
      animation: spin 0.7s linear infinite;
    }
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
  `]
})
export class ProgressButtonComponent {
  @Input() label = '+ New checkout →';
  @Input() doneLabel = 'Ready';
  @Output() completed = new EventEmitter<void>();

  readonly state = signal<'idle' | 'loading' | 'done'>('idle');

  trigger(): void {
    if (this.state() !== 'idle') return;
    this.state.set('loading');
    setTimeout(() => {
      this.state.set('done');
      this.completed.emit();
      setTimeout(() => this.state.set('idle'), 1400);
    }, 800);
  }
}
