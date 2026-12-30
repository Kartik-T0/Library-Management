import { AfterViewInit, Component, ElementRef, OnInit, ViewChild, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { TenantService } from '../../core/services/tenant.service';
import { MagneticDirective } from '../../shared/ui/magnetic.directive';
import { PillSelectComponent, PillSelectOption } from '../../shared/ui/pill-select.component';
import { LoadingButtonDirective } from '../../shared/ui/loading-button.directive';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset' | 'force-change-password';

@Component({
  selector: 'app-auth-page',
  standalone: true,
  imports: [CommonModule, FormsModule, MagneticDirective, PillSelectComponent, LoadingButtonDirective],
  template: `
    <div class="auth-wrap">
      <video
        #bgVideo
        class="auth-bg-video"
        autoplay
        muted
        loop
        playsinline
        [muted]="true"
        [autoplay]="true"
        [loop]="true"
        (canplay)="ensureVideoPlays()"
        preload="auto"
        poster="/auth-bg-poster.jpg"
        aria-hidden="true">
        <source src="/auth-bg.webm" type="video/webm" />
      </video>
      <div class="auth-bg-overlay" aria-hidden="true"></div>
      <div class="auth-card">
        <div class="brand-row">
          <div class="brand-badge">Ashlib</div>
          <span class="tenant-pill">{{ mode() === 'register' ? (selectedTenantName() || 'Select library') : 'Library Workspace' }}</span>
        </div>

        <div class="mode-tabs" *ngIf="mode() === 'login' || mode() === 'register'">
          <button type="button" [class.active]="mode() === 'login'" (click)="switchMode('login')">Sign in</button>
          <button type="button" [class.active]="mode() === 'register'" (click)="switchMode('register')">Register</button>
        </div>

        <h1 *ngIf="mode() === 'login'">Welcome back</h1>
        <h1 *ngIf="mode() === 'register'">Create account</h1>
        <h1 *ngIf="mode() === 'forgot'">Forgot password</h1>
        <h1 *ngIf="mode() === 'reset'">Reset password</h1>
        <h1 *ngIf="mode() === 'force-change-password'">Set your new password</h1>

        <p class="sub" *ngIf="mode() === 'login'">Sign in to your library workspace.</p>
        <p class="sub" *ngIf="mode() === 'register'">Register under {{ selectedTenantName() || 'your library' }}.</p>
        <p class="sub" *ngIf="mode() === 'forgot'">Enter your email to log a reset token to the API console.</p>
        <p class="sub" *ngIf="mode() === 'reset'">Paste the reset token from the console and choose a new password.</p>
        <p class="sub" *ngIf="mode() === 'force-change-password'">You signed in with a temporary password. Please set a new password to continue.</p>

        <div class="alert error" *ngIf="error()">{{ error() }}</div>
        <div class="alert success" *ngIf="info()">{{ info() }}</div>

        <form (ngSubmit)="submit()" class="form">
          <div class="field-group" *ngIf="mode() === 'register' && tenantService.availableTenants().length > 0">
            <span class="field-label">Library</span>
            <app-pill-select
              [options]="tenantSelectOptions()"
              [value]="tenantSlug"
              (valueChange)="onTenantSelect($event)"
              placeholder="Select library..."
              searchPlaceholder="Search library..."
              [fullWidth]="true"
              [fieldStyle]="true"
              [searchable]="true"
              variant="dark-glass"
              ariaLabel="Select library" />
          </div>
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

          <label *ngIf="mode() !== 'force-change-password'">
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

          <ng-container *ngIf="mode() === 'force-change-password'">
            <label>
              <span>New password</span>
              <input type="password" [(ngModel)]="newPassword" name="newPassword" required placeholder="Min 8 chars, digit & uppercase" />
            </label>
            <label>
              <span>Confirm new password</span>
              <input type="password" [(ngModel)]="confirmPassword" name="confirmPassword" required placeholder="Re-enter your new password" />
              <span class="field-hint error" *ngIf="confirmPassword.length > 0 && newPassword !== confirmPassword">
                Passwords do not match
              </span>
            </label>
          </ng-container>

          <button type="submit" appMagnetic [magneticStrength]="0.16" class="submit-btn" [appLoading]="busy()" [disabled]="busy() || (mode() === 'force-change-password' && (!newPassword || newPassword !== confirmPassword))">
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
      position: relative;
      overflow: hidden;
      min-height: 100vh;
      background: #0F1412;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 28px;
      box-sizing: border-box;
    }
    .auth-bg-video {
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      z-index: 0;
      pointer-events: none;
    }
    .auth-bg-overlay {
      position: fixed;
      inset: 0;
      z-index: 1;
      pointer-events: none;
      background: radial-gradient(circle at center, rgba(15, 20, 18, 0.18) 0%, rgba(15, 20, 18, 0.48) 100%);
    }
    .auth-card {
      position: relative;
      z-index: 2;
      width: 100%;
      max-width: 420px;
      background: rgba(15, 24, 20, 0.78);
      backdrop-filter: blur(18px) saturate(135%);
      -webkit-backdrop-filter: blur(18px) saturate(135%);
      border: 1px solid rgba(217, 179, 118, 0.22);
      border-radius: 18px;
      padding: 28px 30px;
      box-shadow: 0 28px 70px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 244, 222, 0.08);
    }
    .brand-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 18px;
    }
    .brand-badge {
      background: rgba(24, 48, 38, 0.95);
      color: #E5C484;
      border: 1px solid rgba(229, 196, 132, 0.28);
      font-weight: 700;
      font-size: 14px;
      padding: 4px 10px;
      border-radius: 8px;
    }
    .tenant-pill {
      font-size: 12px;
      font-weight: 600;
      color: #A7D7BA;
      background: rgba(46, 111, 82, 0.24);
      border: 1px solid rgba(114, 181, 146, 0.26);
      padding: 4px 10px;
      border-radius: 999px;
    }
    .mode-tabs {
      display: grid;
      grid-template-columns: 1fr 1fr;
      background: rgba(8, 14, 11, 0.62);
      border: 1px solid rgba(255, 255, 255, 0.06);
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
      color: #8EA398;
      cursor: pointer;
      transition: background-color 0.2s, color 0.2s;
    }
    .mode-tabs button.active {
      background: rgba(31, 53, 43, 0.95);
      color: #F4EFE4;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
    }
    h1 { margin: 0 0 4px; font-size: 22px; color: #F5F0E6; }
    .sub { margin: 0 0 18px; font-size: 13px; color: #9EB0A6; }
    .form { display: flex; flex-direction: column; gap: 14px; }
    .row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    label, .field-group { display: flex; flex-direction: column; gap: 5px; font-size: 12.5px; font-weight: 600; color: #C9D5CE; min-width: 0; }
    input, select {
      background: rgba(8, 14, 11, 0.65);
      color: #F5F0E6;
      border: 1px solid rgba(159, 178, 167, 0.22);
      border-radius: 10px;
      padding: 9px 12px;
      font-size: 13.5px;
      outline: none;
      transition: border-color 0.2s, box-shadow 0.2s;
    }
    input::placeholder { color: #6B7F74; }
    input:focus, select:focus {
      border-color: #D9B376;
      box-shadow: 0 0 0 3px rgba(217, 179, 118, 0.14);
    }
    input:-webkit-autofill,
    input:-webkit-autofill:hover,
    input:-webkit-autofill:focus {
      -webkit-text-fill-color: #F5F0E6;
      -webkit-box-shadow: 0 0 0 1000px #0B1310 inset;
      transition: background-color 5000s ease-in-out 0s;
    }
    .submit-btn {
      margin-top: 4px;
      background: linear-gradient(135deg, #255A42 0%, #173C2B 100%);
      color: #F5E6C8;
      border: 1px solid rgba(217, 179, 118, 0.34);
      border-radius: 10px;
      padding: 11px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      transition: filter 0.2s, border-color 0.2s;
    }
    .submit-btn:hover:not(:disabled) {
      filter: brightness(1.1);
      border-color: rgba(217, 179, 118, 0.55);
    }
    .submit-btn:disabled { opacity: 0.65; cursor: not-allowed; }
    .alert {
      padding: 9px 12px;
      border-radius: 9px;
      font-size: 12.5px;
      margin-bottom: 14px;
    }
    .alert.error {
      background: rgba(180, 35, 24, 0.22);
      border: 1px solid rgba(248, 113, 113, 0.32);
      color: #FCA5A5;
    }
    .alert.success {
      background: rgba(30, 111, 67, 0.24);
      border: 1px solid rgba(110, 231, 183, 0.3);
      color: #A7F3D0;
    }
    .links {
      margin-top: 14px;
      display: flex;
      justify-content: space-between;
      gap: 10px;
    }
    .link-btn {
      border: none;
      background: transparent;
      color: #D9B376;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      padding: 0;
    }
    .link-btn:hover { color: #ECD09E; }
    @media (max-width: 480px) {
      .auth-wrap { padding: 16px; }
      .auth-card { padding: 22px 18px; border-radius: 16px; }
      .row-2 { grid-template-columns: 1fr; }
      .links { flex-wrap: wrap; }
    }
  `]
})
export class AuthPageComponent implements OnInit, AfterViewInit {
  @ViewChild('bgVideo') bgVideo?: ElementRef<HTMLVideoElement>;

  readonly mode = signal<AuthMode>('login');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly info = signal<string | null>(null);

  tenantSlug = '';
  readonly tenantSelectOptions = computed<PillSelectOption[]>(() =>
    this.tenantService.availableTenants().map(t => ({ value: t.subdomain, label: t.name }))
  );
  email = '';
  password = '';
  newPassword = '';
  confirmPassword = '';
  firstName = '';
  lastName = '';
  resetToken = '';

  constructor(
    private authService: AuthService,
    public tenantService: TenantService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.tenantService.loadPublicTenants();
  }

  onTenantSelect(slug: string): void {
    this.tenantSlug = slug;
    this.tenantService.setTenantSlug(slug, false);
  }

  selectedTenantName(): string {
    return this.tenantService.availableTenants().find((t) => t.subdomain === this.tenantSlug)?.name ?? '';
  }

  ngAfterViewInit(): void {
    this.ensureVideoPlays();
  }

  ensureVideoPlays(): void {
    const video = this.bgVideo?.nativeElement;
    if (!video) return;
    video.muted = true;
    video.defaultMuted = true;
    if (video.paused) {
      void video.play().catch(() => {});
    }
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
      case 'force-change-password': return 'Set password & continue';
    }
  }

  submit(): void {
    this.error.set(null);
    this.info.set(null);
    this.busy.set(true);

    const m = this.mode();
    if (m === 'login') {
      this.authService.login({ email: this.email, password: this.password }).subscribe({
        next: (res) => {
          this.busy.set(false);
          const slug = this.authService.jwtTenantSubdomain();
          if (slug) {
            this.tenantService.setTenantSlug(slug);
          } else {
            this.tenantService.loadCurrentTenant();
          }
          if (res?.mustChangePassword) {
            this.newPassword = '';
            this.confirmPassword = '';
            this.mode.set('force-change-password');
            return;
          }
          this.router.navigate(['/overview']);
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(err?.error?.error || 'Login failed.');
        }
      });
    } else if (m === 'register') {
      if (!this.tenantSlug) {
        this.busy.set(false);
        this.error.set('Please select a library.');
        return;
      }
      this.tenantService.setTenantSlug(this.tenantSlug, false);
      this.authService.register({
        email: this.email,
        password: this.password,
        firstName: this.firstName,
        lastName: this.lastName
      }).subscribe({
        next: () => {
          this.busy.set(false);
          const slug = this.authService.jwtTenantSubdomain() || this.tenantSlug;
          this.tenantService.setTenantSlug(slug);
          this.router.navigate(['/overview']);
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
    } else if (m === 'force-change-password') {
      if (!this.newPassword || this.newPassword !== this.confirmPassword) {
        this.busy.set(false);
        this.error.set('Passwords do not match.');
        return;
      }
      this.authService.changePassword({
        currentPassword: this.password,
        newPassword: this.newPassword
      }).subscribe({
        next: () => {
          this.busy.set(false);
          this.router.navigate(['/overview']);
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(err?.error?.error || 'Could not update password.');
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
