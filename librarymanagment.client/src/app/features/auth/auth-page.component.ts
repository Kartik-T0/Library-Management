import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { TenantService } from '../../core/services/tenant.service';
import { MagneticDirective } from '../../shared/ui/magnetic.directive';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

@Component({
  selector: 'app-auth-page',
  standalone: true,
  imports: [CommonModule, FormsModule, MagneticDirective],
  template: `
    <div class="auth-wrap">
      <div class="auth-card">
        <div class="brand-row">
          <div class="brand-badge">folio.</div>
          <span class="tenant-pill">{{ tenantService.tenant()?.name || tenantSlug }}</span>
        </div>

        <div class="mode-tabs" *ngIf="mode() === 'login' || mode() === 'register'">
          <button type="button" [class.active]="mode() === 'login'" (click)="switchMode('login')">Sign in</button>
          <button type="button" [class.active]="mode() === 'register'" (click)="switchMode('register')">Register</button>
        </div>

        <h1 *ngIf="mode() === 'login'">Welcome back</h1>
        <h1 *ngIf="mode() === 'register'">Create account</h1>
        <h1 *ngIf="mode() === 'forgot'">Forgot password</h1>
        <h1 *ngIf="mode() === 'reset'">Reset password</h1>

        <p class="sub" *ngIf="mode() === 'login'">Sign in to your library workspace.</p>
        <p class="sub" *ngIf="mode() === 'register'">Register under {{ tenantService.tenant()?.name || tenantSlug }}.</p>
        <p class="sub" *ngIf="mode() === 'forgot'">Enter your email to log a reset token to the API console.</p>
        <p class="sub" *ngIf="mode() === 'reset'">Paste the reset token from the console and choose a new password.</p>

        <div class="alert error" *ngIf="error()">{{ error() }}</div>
        <div class="alert success" *ngIf="info()">{{ info() }}</div>

        <form (ngSubmit)="submit()" class="form">
          <div class="row-2" *ngIf="mode() === 'register'">
            <label>
              <span>First name</span>
              <input type="text" [(ngModel)]="firstName" name="firstName" required placeholder="Alice" />
            </label>
            <label>
              <span>Last name</span>
              <input type="text" [(ngModel)]="lastName" name="lastName" required placeholder="Reader" />
            </label>
          </div>

          <label>
            <span>Email</span>
            <input type="email" [(ngModel)]="email" name="email" required placeholder="alice@central.org" />
          </label>

          <label *ngIf="mode() === 'reset'">
            <span>Reset token</span>
            <input type="text" [(ngModel)]="resetToken" name="resetToken" required placeholder="Paste token from API console" />
          </label>

          <label *ngIf="mode() === 'login' || mode() === 'register' || mode() === 'reset'">
            <span>{{ mode() === 'reset' ? 'New password' : 'Password' }}</span>
            <input type="password" [(ngModel)]="password" name="password" required placeholder="Min 8 chars, digit & uppercase" />
          </label>

          <button type="submit" appMagnetic [magneticStrength]="0.16" class="submit-btn" [disabled]="busy()">
            {{ busy() ? 'Working...' : submitLabel() }}
          </button>
        </form>

        <div class="links">
          <button type="button" class="link-btn" *ngIf="mode() === 'login'" (click)="switchMode('forgot')">
            Forgot password?
          </button>
          <button type="button" class="link-btn" *ngIf="mode() === 'forgot'" (click)="switchMode('reset')">
            Have a token? Reset password
          </button>
          <button type="button" class="link-btn" *ngIf="mode() === 'forgot' || mode() === 'reset'" (click)="switchMode('login')">
            Back to sign in
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .auth-wrap {
      min-height: 100vh;
      background: var(--bg-page, #F8F7F4);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 28px;
      box-sizing: border-box;
    }
    .auth-card {
      width: 100%;
      max-width: 420px;
      background: #FFFFFF;
      border: 1px solid #ECEAE4;
      border-radius: 18px;
      padding: 28px 30px;
      box-shadow: 0 14px 36px rgba(18, 43, 34, 0.08);
    }
    .brand-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 18px;
    }
    .brand-badge {
      background: #122B22;
      color: #D9F2B4;
      font-weight: 700;
      font-size: 14px;
      padding: 4px 10px;
      border-radius: 8px;
    }
    .tenant-pill {
      font-size: 12px;
      font-weight: 600;
      color: #2E6F52;
      background: #E9F5E3;
      padding: 4px 10px;
      border-radius: 999px;
    }
    .mode-tabs {
      display: grid;
      grid-template-columns: 1fr 1fr;
      background: #F4F2ED;
      padding: 4px;
      border-radius: 10px;
      margin-bottom: 18px;
    }
    .mode-tabs button {
      border: none;
      background: transparent;
      padding: 7px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      color: #5C5A52;
      cursor: pointer;
    }
    .mode-tabs button.active {
      background: #FFFFFF;
      color: #161614;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
    }
    h1 { margin: 0 0 4px; font-size: 22px; color: #161614; }
    .sub { margin: 0 0 18px; font-size: 13px; color: #6E6C64; }
    .form { display: flex; flex-direction: column; gap: 14px; }
    .row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    label { display: flex; flex-direction: column; gap: 5px; font-size: 12.5px; font-weight: 600; color: #3A3934; }
    input {
      border: 1px solid #E2DFD7;
      border-radius: 10px;
      padding: 9px 12px;
      font-size: 13.5px;
      outline: none;
      transition: border-color 0.2s;
    }
    input:focus { border-color: #122B22; }
    .submit-btn {
      margin-top: 4px;
      background: #122B22;
      color: #D9F2B4;
      border: none;
      border-radius: 10px;
      padding: 11px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }
    .submit-btn:disabled { opacity: 0.65; cursor: not-allowed; }
    .alert {
      padding: 9px 12px;
      border-radius: 9px;
      font-size: 12.5px;
      margin-bottom: 14px;
    }
    .alert.error { background: #FCECE8; color: #B42318; }
    .alert.success { background: #E8F5EC; color: #1E6F43; }
    .links {
      margin-top: 14px;
      display: flex;
      justify-content: space-between;
      gap: 10px;
    }
    .link-btn {
      border: none;
      background: transparent;
      color: #2E6F52;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      padding: 0;
    }
  `]
})
export class AuthPageComponent {
  readonly mode = signal<AuthMode>('login');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly info = signal<string | null>(null);

  tenantSlug = 'central';
  email = '';
  password = '';
  firstName = '';
  lastName = '';
  resetToken = '';

  constructor(
    private authService: AuthService,
    public tenantService: TenantService,
    private route: ActivatedRoute,
    private router: Router
  ) {
    this.route.paramMap.subscribe((params) => {
      const slug = params.get('tenant') ?? 'central';
      this.tenantSlug = slug;
      this.tenantService.setTenantSlug(slug);
    });
  }

  switchMode(next: AuthMode): void {
    this.mode.set(next);
    this.error.set(null);
    this.info.set(null);
  }

  submitLabel(): string {
    switch (this.mode()) {
      case 'login': return 'Sign in';
      case 'register': return 'Create account';
      case 'forgot': return 'Send reset link';
      case 'reset': return 'Reset password';
    }
  }

  submit(): void {
    this.error.set(null);
    this.info.set(null);
    this.busy.set(true);

    const m = this.mode();
    if (m === 'login') {
      this.authService.login({ email: this.email, password: this.password }).subscribe({
        next: () => {
          this.busy.set(false);
          this.router.navigate(['/', this.tenantSlug, 'overview']);
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(err?.error?.error || 'Login failed.');
        }
      });
    } else if (m === 'register') {
      this.authService.register({
        email: this.email,
        password: this.password,
        firstName: this.firstName,
        lastName: this.lastName
      }).subscribe({
        next: () => {
          this.busy.set(false);
          this.router.navigate(['/', this.tenantSlug, 'overview']);
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(err?.error?.error || 'Registration failed.');
        }
      });
    } else if (m === 'forgot') {
      this.authService.forgotPassword(this.email).subscribe({
        next: (res) => {
          this.busy.set(false);
          this.info.set(res.message);
        },
        error: () => {
          this.busy.set(false);
          this.error.set('Could not process request.');
        }
      });
    } else {
      this.authService.resetPassword({
        email: this.email,
        token: this.resetToken,
        newPassword: this.password
      }).subscribe({
        next: (res) => {
          this.busy.set(false);
          this.info.set(res.message + ' You can now sign in.');
          this.mode.set('login');
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(err?.error?.error || 'Password reset failed.');
        }
      });
    }
  }
}
