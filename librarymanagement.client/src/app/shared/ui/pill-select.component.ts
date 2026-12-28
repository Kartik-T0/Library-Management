import {
  Component,
  ElementRef,
  EventEmitter,
  HostBinding,
  HostListener,
  Input,
  Output,
  ViewChild,
  computed,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

export interface PillSelectOption {
  value: string;
  label: string;
}

@Component({
  selector: 'app-pill-select',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div
      class="pill-select"
      [class.open]="open()"
      [class.full-width]="fullWidth"
      [class.field-style]="fieldStyle"
      [class.dark-glass]="variant === 'dark-glass'">

      <div
        *ngIf="isSearchMode() && open(); else buttonTrigger"
        class="pill-trigger pill-trigger-input-wrap"
        (click)="focusSearchInput()">
        <input
          #searchInput
          type="text"
          class="trigger-search-input"
          [ngModel]="searchQuery()"
          (ngModelChange)="onSearchInput($event)"
          [placeholder]="triggerPlaceholder()"
          [attr.aria-label]="ariaLabel"
          autocomplete="off"
          (keydown)="onSearchKeydown($event)" />
        <div class="trigger-icons">
          <button
            *ngIf="clearable && hasSelectedOption()"
            type="button"
            class="clear-btn"
            tabindex="-1"
            aria-label="Clear selection"
            title="Clear"
            (click)="clearSelection($event)">
            ✕
          </button>
          <button
            type="button"
            class="chevron-btn"
            tabindex="-1"
            aria-label="Close options"
            (click)="closeMenu($event)">
            <svg class="chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="6 9 12 15 18 9"/>
            </svg>
          </button>
        </div>
      </div>

      <ng-template #buttonTrigger>
        <button
          type="button"
          class="pill-trigger"
          [attr.aria-label]="ariaLabel"
          [attr.aria-expanded]="open()"
          (click)="toggle($event)"
          (keydown)="onTriggerKeydown($event)">
          <span class="trigger-text" [class.is-placeholder]="!hasSelectedOption()">{{ selectedLabel() }}</span>
          <span class="trigger-icons">
            <span
              *ngIf="clearable && hasSelectedOption()"
              role="button"
              tabindex="-1"
              class="clear-btn"
              aria-label="Clear selection"
              title="Clear"
              (click)="clearSelection($event)">
              ✕
            </span>
            <svg class="chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="6 9 12 15 18 9"/>
            </svg>
          </span>
        </button>
      </ng-template>

      <div
        class="pill-menu"
        role="listbox"
        [attr.aria-label]="ariaLabel"
        (mouseleave)="highlightedIdx.set(-1)"
        (click)="$event.preventDefault(); $event.stopPropagation()">
        <div class="pill-options-scroll">
          <button
            type="button"
            class="pill-option"
            role="option"
            *ngFor="let opt of filteredOptions(); let i = index"
            [class.selected]="opt.value === value && hasSelectedOption()"
            [class.highlighted]="i === highlightedIdx()"
            [attr.aria-selected]="opt.value === value && hasSelectedOption()"
            [title]="opt.label"
            (mouseenter)="highlightedIdx.set(i)"
            (click)="select(opt.value, $event)">
            <span class="opt-label">{{ opt.label }}</span>
            <svg
              *ngIf="opt.value === value && hasSelectedOption()"
              class="opt-check"
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.6"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          </button>

          <div class="pill-empty" *ngIf="filteredOptions().length === 0">
            No matching options
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host {
      display: inline-block;
      max-width: 100%;
    }
    :host.is-full-width {
      display: block;
      width: 100%;
      min-width: 0;
    }
    .pill-select {
      position: relative;
      display: inline-block;
      width: 192px;
      min-width: 192px;
      max-width: 100%;
    }
    .pill-select.open {
      z-index: 65;
    }
    .pill-select.full-width {
      display: block;
      width: 100%;
      min-width: 0;
    }
    .pill-trigger {
      width: 100%;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 9px 12px;
      border-radius: 10px;
      border: 1px solid var(--border-color, #E2DFD7);
      background: var(--bg-surface, #FAF9F6);
      color: var(--text-primary, #161614);
      font-size: 13px;
      font-weight: 500;
      min-height: 38px;
      font-family: inherit;
      text-align: left;
      cursor: pointer;
      outline: none;
      transition: border-color 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
    }
    .pill-trigger-input-wrap {
      cursor: text;
      padding-top: 0;
      padding-bottom: 0;
    }
    .trigger-search-input {
      flex: 1;
      min-width: 0;
      width: 100%;
      border: none !important;
      background: transparent !important;
      box-shadow: none !important;
      outline: none !important;
      padding: 8px 0 !important;
      margin: 0;
      color: var(--text-primary, #161614);
      font-size: inherit;
      font-weight: 500;
      font-family: inherit;
    }
    .trigger-search-input::placeholder {
      color: var(--text-muted, #78766E);
      opacity: 0.9;
    }
    .trigger-icons {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      flex-shrink: 0;
    }
    .clear-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 17px;
      height: 17px;
      border-radius: 50%;
      border: none;
      background: rgba(120, 118, 110, 0.16);
      color: var(--text-muted, #6E6C64);
      font-size: 10px;
      line-height: 1;
      padding: 0;
      cursor: pointer;
      transition: background 0.15s ease, color 0.15s ease;
    }
    .clear-btn:hover {
      background: rgba(217, 179, 118, 0.25);
      color: var(--text-primary, #161614);
    }
    .chevron-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: none;
      background: transparent;
      padding: 2px;
      margin: -2px;
      color: inherit;
      cursor: pointer;
      flex-shrink: 0;
    }
    .pill-trigger:hover,
    .pill-trigger:focus-visible,
    .pill-select.open .pill-trigger {
      border-color: var(--accent-gold, #C59B57);
      box-shadow: 0 0 0 3px rgba(217, 179, 118, 0.15);
    }
    .trigger-text {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .trigger-text.is-placeholder {
      color: var(--text-muted, #78766E);
    }
    .chevron {
      flex-shrink: 0;
      color: var(--text-muted, #6E6C64);
      transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), color 0.18s ease;
    }
    .pill-select.open .chevron {
      transform: rotate(180deg);
      color: var(--accent-gold, #C59B57);
    }
    .pill-menu {
      position: absolute;
      top: calc(100% + 6px);
      left: 0;
      right: 0;
      width: 100%;
      min-width: 100%;
      max-width: 100%;
      box-sizing: border-box;
      padding: 6px;
      border-radius: 12px;
      background: var(--bg-card, #FFFFFF);
      border: 1px solid var(--border-color, #E2DFD7);
      box-shadow: 0 16px 36px rgba(18, 43, 34, 0.18);
      z-index: 70;
      display: flex;
      flex-direction: column;
      transform-origin: top center;
      transform: scale(0.97) translateY(-4px);
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.15s ease, visibility 0.15s ease;
    }
    .pill-select.open .pill-menu {
      transform: scale(1) translateY(0);
      opacity: 1;
      visibility: visible;
      pointer-events: auto;
    }
    .pill-options-scroll {
      max-height: 240px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .pill-option {
      width: 100%;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      text-align: left;
      border: 1px solid transparent;
      background: transparent;
      color: var(--text-primary, #161614);
      padding: 8px 10px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 500;
      font-family: inherit;
      cursor: pointer;
      transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
    }
    .opt-label {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .opt-check {
      flex-shrink: 0;
      color: currentColor;
    }
    .pill-option:hover:not(.selected),
    .pill-option.highlighted:not(.selected) {
      background: rgba(46, 111, 82, 0.12);
    }
    .pill-option.selected {
      background: #143327;
      color: #E2F4C5;
      border-color: rgba(217, 179, 118, 0.28);
      font-weight: 600;
    }
    .pill-empty {
      padding: 10px 12px;
      font-size: 12.5px;
      color: var(--text-muted, #78766E);
      text-align: center;
    }

    /* Dark workspace theme & Always-dark glass variant (Auth screen) — unified palette */
    :host-context([data-theme="dark"]) .pill-menu,
    .pill-select.dark-glass .pill-menu {
      background: #13211B !important;
      border: 1px solid rgba(217, 179, 118, 0.24) !important;
      box-shadow: 0 18px 40px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 244, 222, 0.05) !important;
    }
    :host-context([data-theme="dark"]) .pill-option:hover:not(.selected),
    :host-context([data-theme="dark"]) .pill-option.highlighted:not(.selected),
    .pill-select.dark-glass .pill-option:hover:not(.selected),
    .pill-select.dark-glass .pill-option.highlighted:not(.selected) {
      background: rgba(217, 179, 118, 0.11) !important;
    }
    :host-context([data-theme="dark"]) .pill-option.selected,
    .pill-select.dark-glass .pill-option.selected {
      background: linear-gradient(135deg, #1E4A37 0%, #153527 100%) !important;
      color: #F3E5C8 !important;
      border-color: rgba(217, 179, 118, 0.36) !important;
    }
    .pill-select.dark-glass .pill-trigger {
      background: #101A16 !important;
      color: #F0EBE0 !important;
      border: 1px solid rgba(217, 179, 118, 0.18) !important;
    }
    .pill-select.dark-glass .trigger-text.is-placeholder,
    .pill-select.dark-glass .trigger-search-input::placeholder {
      color: #93A89D !important;
    }
    .pill-select.dark-glass .trigger-search-input,
    .pill-select.dark-glass .pill-option {
      color: #F0EBE0 !important;
    }
    .pill-select.dark-glass .pill-trigger:hover,
    .pill-select.dark-glass.open .pill-trigger {
      border-color: #D9B376 !important;
      box-shadow: 0 0 0 3px rgba(217, 179, 118, 0.15) !important;
    }
    .pill-select.dark-glass .chevron {
      color: #93A89D !important;
    }
    .pill-select.dark-glass.open .chevron {
      color: #D9B376 !important;
    }
  `]
})
export class PillSelectComponent {
  @Input() set options(val: PillSelectOption[]) {
    this._options.set(val ?? []);
  }
  get options(): PillSelectOption[] {
    return this._options();
  }

  @Input() value = '';
  @Input() placeholder = 'Select...';
  @Input() ariaLabel = 'Select option';
  @Input() fullWidth = false;
  @Input() fieldStyle = true;
  @Input() searchable = true;
  @Input() clearable = false;
  @Input() searchPlaceholder = '';
  @Input() variant: 'default' | 'dark-glass' = 'default';
  @Output() valueChange = new EventEmitter<string>();

  @ViewChild('searchInput') searchInput?: ElementRef<HTMLInputElement>;

  @HostBinding('class.is-full-width')
  get isFullWidthHost(): boolean {
    return this.fullWidth;
  }

  private readonly _options = signal<PillSelectOption[]>([]);
  readonly open = signal(false);
  readonly searchQuery = signal('');
  readonly highlightedIdx = signal(-1);

  readonly isSearchMode = computed(() => this.searchable);

  readonly filteredOptions = computed(() => {
    const list = this._options();
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return list;
    return list.filter(o => o.label.toLowerCase().includes(q));
  });

  constructor(private el: ElementRef<HTMLElement>) {}

  hasSelectedOption(): boolean {
    return this.value !== '' && this._options().some(o => o.value === this.value);
  }

  selectedLabel(): string {
    if (this.hasSelectedOption()) {
      return this._options().find(o => o.value === this.value)!.label;
    }
    return this.placeholder;
  }

  triggerPlaceholder(): string {
    if (this.hasSelectedOption()) {
      return this.selectedLabel();
    }
    return this.searchPlaceholder || this.placeholder;
  }

  toggle(event: Event): void {
    event.preventDefault();
    const next = !this.open();
    this.open.set(next);
    this.searchQuery.set('');
    this.highlightedIdx.set(-1);
    if (next && this.isSearchMode()) {
      setTimeout(() => this.searchInput?.nativeElement.focus(), 10);
    }
  }

  focusSearchInput(): void {
    this.searchInput?.nativeElement.focus();
  }

  clearSelection(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.value = '';
    this.valueChange.emit('');
    this.searchQuery.set('');
    this.highlightedIdx.set(-1);
  }

  closeMenu(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.open.set(false);
    this.searchQuery.set('');
    this.highlightedIdx.set(-1);
  }

  onSearchInput(val: string): void {
    this.searchQuery.set(val);
    this.highlightedIdx.set(val.trim() ? 0 : -1);
  }

  select(val: string, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    const nextVal = this.clearable && this.value === val ? '' : val;
    this.value = nextVal;
    this.valueChange.emit(nextVal);
    this.open.set(false);
    this.searchQuery.set('');
    this.highlightedIdx.set(-1);
  }

  onTriggerKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!this.open()) {
        this.open.set(true);
        if (this.isSearchMode()) {
          setTimeout(() => this.searchInput?.nativeElement.focus(), 10);
        }
        return;
      }
      const opts = this.filteredOptions();
      if (opts.length === 0) return;
      const idx = opts.findIndex(o => o.value === this.value);
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      const nextIdx = idx < 0 ? 0 : (idx + delta + opts.length) % opts.length;
      this.value = opts[nextIdx].value;
      this.valueChange.emit(this.value);
    } else if (event.key === 'Tab' && this.open()) {
      this.open.set(false);
    }
  }

  onSearchKeydown(event: KeyboardEvent): void {
    const opts = this.filteredOptions();
    if (event.key === 'Escape') {
      event.stopPropagation();
      this.open.set(false);
      this.searchQuery.set('');
      this.highlightedIdx.set(-1);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (opts.length > 0) {
        this.highlightedIdx.update(idx => (idx + 1) % opts.length);
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (opts.length > 0) {
        this.highlightedIdx.update(idx => (idx <= 0 ? opts.length - 1 : idx - 1));
      }
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (opts.length > 0) {
        const idx = this.highlightedIdx();
        const pick = idx >= 0 && idx < opts.length ? opts[idx] : opts[0];
        this.select(pick.value, event);
      }
    } else if (event.key === 'Tab') {
      this.open.set(false);
      this.searchQuery.set('');
      this.highlightedIdx.set(-1);
    }
  }

  @HostListener('document:click', ['$event'])
  onDocClick(event: Event): void {
    if (!this.open()) return;
    const inside = typeof event.composedPath === 'function'
      ? event.composedPath().includes(this.el.nativeElement)
      : this.el.nativeElement.contains(event.target as Node);
    if (!inside) {
      this.open.set(false);
      this.searchQuery.set('');
      this.highlightedIdx.set(-1);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.open()) {
      this.open.set(false);
      this.searchQuery.set('');
      this.highlightedIdx.set(-1);
    }
  }
}
