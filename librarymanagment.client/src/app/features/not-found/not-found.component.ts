import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-not-found',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="not-found">
      <div class="card">
        <div class="code">404</div>
        <h1>Tenant not found</h1>
        <p>The library workspace you requested does not exist or is currently inactive.</p>
      </div>
    </div>
  `,
  styles: [`
    .not-found {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #F8F7F4;
      padding: 24px;
    }
    .card {
      background: #FFFFFF;
      border: 1px solid #ECEAE4;
      border-radius: 16px;
      padding: 40px 48px;
      text-align: center;
      max-width: 420px;
    }
    .code {
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.1em;
      color: #2E6F52;
      margin-bottom: 8px;
    }
    h1 {
      margin: 0 0 10px;
      font-size: 24px;
      color: #161614;
    }
    p {
      margin: 0;
      font-size: 14px;
      color: #6E6C64;
      line-height: 1.5;
    }
  `]
})
export class NotFoundComponent {}
