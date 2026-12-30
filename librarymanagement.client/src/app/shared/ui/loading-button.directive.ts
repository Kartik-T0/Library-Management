import { Directive, ElementRef, HostBinding, Input, OnChanges, Renderer2 } from '@angular/core';

@Directive({
  selector: 'button[appLoading]',
  standalone: true
})
export class LoadingButtonDirective implements OnChanges {
  @Input('appLoading') loading = false;

  private spinnerEl: HTMLElement | null = null;

  @HostBinding('class.is-loading')
  get isLoadingClass(): boolean {
    return this.loading;
  }

  @HostBinding('attr.aria-busy')
  get ariaBusy(): string | null {
    return this.loading ? 'true' : null;
  }

  constructor(private el: ElementRef<HTMLButtonElement>, private renderer: Renderer2) {}

  ngOnChanges(): void {
    const btn = this.el.nativeElement;
    if (this.loading) {
      const rect = btn.getBoundingClientRect();
      if (rect.width > 0) {
        this.renderer.setStyle(btn, 'min-width', `${Math.ceil(rect.width)}px`);
      }
      this.renderer.setProperty(btn, 'disabled', true);
      if (!this.spinnerEl) {
        const sp = this.renderer.createElement('span');
        this.renderer.addClass(sp, 'btn-spinner');
        this.renderer.setAttribute(sp, 'aria-hidden', 'true');
        this.renderer.insertBefore(btn, sp, btn.firstChild);
        this.spinnerEl = sp;
      }
    } else {
      this.renderer.removeStyle(btn, 'min-width');
      this.renderer.setProperty(btn, 'disabled', false);
      if (this.spinnerEl) {
        this.renderer.removeChild(btn, this.spinnerEl);
        this.spinnerEl = null;
      }
    }
  }
}
