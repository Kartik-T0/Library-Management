import { Directive, ElementRef, HostListener, Input, OnDestroy, Renderer2 } from '@angular/core';

@Directive({
  selector: '[appVelocityTilt]',
  standalone: true
})
export class VelocityTiltDirective implements OnDestroy {
  @Input() maxTilt = 5;
  private rafId: number | null = null;
  private lastX = 0;
  private lastY = 0;

  constructor(private el: ElementRef<HTMLElement>, private renderer: Renderer2) {
    this.renderer.setStyle(this.el.nativeElement, 'transform-style', 'preserve-3d');
    this.renderer.setStyle(this.el.nativeElement, 'transition', 'transform 0.4s cubic-bezier(0.22, 1, 0.36, 1)');
  }

  @HostListener('mousemove', ['$event'])
  onMouseMove(e: MouseEvent): void {
    const rect = this.el.nativeElement.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;

    const vx = Math.max(-1, Math.min(1, (e.clientX - this.lastX) * 0.04));
    const vy = Math.max(-1, Math.min(1, (e.clientY - this.lastY) * 0.04));
    this.lastX = e.clientX;
    this.lastY = e.clientY;

    const rotY = (nx + vx * 0.35) * this.maxTilt;
    const rotX = -(ny + vy * 0.35) * this.maxTilt;

    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(() => {
      this.renderer.setStyle(this.el.nativeElement, 'transition', 'transform 0.12s ease-out');
      this.renderer.setStyle(
        this.el.nativeElement,
        'transform',
        `perspective(900px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateY(-1px)`
      );
    });
  }

  @HostListener('mouseleave')
  onMouseLeave(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.renderer.setStyle(this.el.nativeElement, 'transition', 'transform 0.5s cubic-bezier(0.22, 1, 0.36, 1)');
    this.renderer.setStyle(this.el.nativeElement, 'transform', 'perspective(900px) rotateX(0deg) rotateY(0deg) translateY(0)');
  }

  ngOnDestroy(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }
}
