import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-squash-toggle',
  standalone: true,
  imports: [CommonModule],
  template: `
    <button
      type="button"
      role="switch"
      [attr.aria-checked]="checked"
      [attr.aria-label]="label"
      class="toggle-track"
      [class.checked]="checked"
      (click)="toggle()">
      <span class="toggle-thumb"></span>
    </button>
  `,
  styles: [`
    .toggle-track {
      position: relative;
      width: 44px;
      height: 24px;
      border-radius: 999px;
      border: 1px solid #D9D6CE;
      background: #EAE7DF;
      padding: 2px;
      cursor: pointer;
      transition: background 0.25s ease, border-color 0.25s ease;
    }
    .toggle-track.checked {
      background: #122B22;
      border-color: #122B22;
    }
    .toggle-thumb {
      display: block;
      width: 18px;
      height: 18px;
      border-radius: 999px;
      background: #FFFFFF;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18);
      transform: translateX(0) scaleX(1);
      transition: transform 0.32s cubic-bezier(0.34, 1.56, 0.64, 1), width 0.18s ease;
    }
    .toggle-track:active .toggle-thumb {
      width: 23px;
    }
    .toggle-track.checked .toggle-thumb {
      transform: translateX(20px) scaleX(1);
      background: #D9F2B4;
    }
    .toggle-track.checked:active .toggle-thumb {
      transform: translateX(15px);
      width: 23px;
    }
  `]
})
export class SquashToggleComponent {
  @Input() checked = false;
  @Input() label = 'Toggle';
  @Output() checkedChange = new EventEmitter<boolean>();

  toggle(): void {
    this.checked = !this.checked;
    this.checkedChange.emit(this.checked);
  }
}
