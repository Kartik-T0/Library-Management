import { Component, ElementRef, EventEmitter, HostListener, Input, Output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

export interface PillSelectOption {
  value: string;
  label: string;
}

@Component({
  selector: 'app-pill-select',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="pill-select" [class.open]="open()">
      <button
        type="button"
        class="pill-trigger"
        [attr.aria-label]="ariaLabel"
        [attr.aria-expanded]="open()"
        (click)="toggle($event)">
        <span class="trigger-text">{{ selectedLabel() }}</span>
        <svg class="chevron" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9"/>
        </svg>
      </button>

      <div class="pill-menu" role="listbox" [attr.aria-label]="ariaLabel">
        <button
          type="button"
          class="pill-option"
          role="option"
          *ngFor="let opt of options"
          [class.selected]="opt.value === value"
          [attr.aria-selected]="opt.value === value"
          (click)="select(opt.value, $event)">
          {{ opt.label }}
        </button>
      </div>
    </div>
  `,
  styles: [`
    .pill-select {
      position: relative;
      display: inline-block;
      min-width: 148px;
    }
    .pill-trigger {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 7px 14px;
      border-radius: 999px;
      border: 1.5px solid var(--border-color, #E2DFD7);
      background: var(--bg-surface, #FAF9F6);
      color: var(--text-primary, #161614);
      font-size: 12.5px;
      font-weight: 600;
      font-family: inherit;
      cursor: pointer;
      transition: border-color 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
    }
    .pill-trigger:hover,
    .pill-select.open .pill-trigger {
      border-color: #2E6F52;
      box-shadow: 0 0 0 3px rgba(46, 111, 82, 0.16);
    }
    .trigger-text {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .chevron {
      flex-shrink: 0;
      color: var(--text-muted, #6E6C64);
      transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .pill-select.open .chevron {
      transform: rotate(180deg);
      color: #2E6F52;
    }
    .pill-menu {
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      min-width: 100%;
      width: max-content;
      max-width: 240px;
      max-height: 260px;
      overflow-y: auto;
      padding: 6px;
      border-radius: 18px;
      background: var(--bg-card, #FFFFFF);
      border: 1px solid var(--border-color, #E2DFD7);
      box-shadow: 0 16px 34px rgba(18, 43, 34, 0.2);
      z-index: 50;
      display: flex;
      flex-direction: column;
      gap: 2px;
      transform-origin: top center;
      transform: scale(0.95) translateY(-4px);
      opacity: 0;
      pointer-events: none;
      transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.15s ease;
    }
    .pill-select.open .pill-menu {
      transform: scale(1) translateY(0);
      opacity: 1;
      pointer-events: auto;
    }
    .pill-option {
      width: 100%;
      text-align: left;
      border: none;
      background: transparent;
      color: var(--text-primary, #161614);
      padding: 7px 12px;
      border-radius: 999px;
      font-size: 12.5px;
      font-weight: 500;
      font-family: inherit;
      cursor: pointer;
      transition: background 0.15s ease, color 0.15s ease;
    }
    .pill-option:hover {
      background: rgba(46, 111, 82, 0.14);
    }
    .pill-option.selected {
      background: #122B22;
      color: #D9F2B4;
      font-weight: 700;
    }
  `]
})
export class PillSelectComponent {
  @Input() options: PillSelectOption[] = [];
  @Input() value = '';
  @Input() ariaLabel = 'Select option';
  @Output() valueChange = new EventEmitter<string>();

  readonly open = signal(false);

  constructor(private el: ElementRef<HTMLElement>) {}

  selectedLabel(): string {
    return this.options.find(o => o.value === this.value)?.label ?? this.value ?? 'Select';
  }

  toggle(event: Event): void {
    event.stopPropagation();
    this.open.update(v => !v);
  }

  select(val: string, event: Event): void {
    event.stopPropagation();
    this.value = val;
    this.valueChange.emit(val);
    this.open.set(false);
  }

  @HostListener('document:click', ['$event'])
  onDocClick(event: Event): void {
    if (this.open() && !this.el.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.open()) this.open.set(false);
  }
}
