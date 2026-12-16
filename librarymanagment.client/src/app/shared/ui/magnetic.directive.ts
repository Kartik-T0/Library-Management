import { Directive, ElementRef, HostListener, Input, OnDestroy, Renderer2 } from '@angular/core';

@Directive({
  selector: '[appMagnetic]',
  standalone: true
})
export class MagneticDirective implements OnDestroy {
  @Input() magneticStrength = 0.28;
  private rafId: number | null = null;

  constructor(private el: ElementRef<HTMLElement>, private renderer: Renderer2) {
    this.renderer.setStyle(this.el.nativeElement, 'transition', 'transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)');
    this.renderer.setStyle(this.el.nativeElement, 'will-change', 'transform');
  }

  @HostListener('mousemove', ['$event'])
  onMouseMove(e: MouseEvent): void {
    const rect = this.el.nativeElement.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * this.magneticStrength;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * this.magneticStrength;

    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(() => {
      this.renderer.setStyle(this.el.nativeElement, 'transition', 'transform 0.12s ease-out');
      this.renderer.setStyle(this.el.nativeElement, 'transform', `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`);
    });
  }

  @HostListener('mouseleave')
  onMouseLeave(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.renderer.setStyle(this.el.nativeElement, 'transition', 'transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)');
    this.renderer.setStyle(this.el.nativeElement, 'transform', 'translate3d(0, 0, 0)');
  }

  ngOnDestroy(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }
}
