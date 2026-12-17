import { Directive, Input } from '@angular/core';

@Directive({
  selector: '[appMagnetic]',
  standalone: true
})
export class MagneticDirective {
  @Input() magneticStrength = 0.28;
}
