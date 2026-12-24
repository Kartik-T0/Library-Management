import { Component } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

@Component({
  selector: 'app-placeholder-page',
  standalone: true,
  template: `
    <div class="placeholder">
      <h2>{{ title }}</h2>
      <p>This module will be connected in an upcoming step.</p>
    </div>
  `,
  styles: [`
    .placeholder {
      padding: 32px;
    }
    h2 {
      margin: 0 0 8px;
      color: #161614;
    }
    p {
      margin: 0;
      color: #6E6C64;
    }
  `]
})
export class PlaceholderPageComponent {
  readonly title: string;
  constructor(route: ActivatedRoute) {
    this.title = route.snapshot.data['title'] ?? 'Workspace';
  }
}
