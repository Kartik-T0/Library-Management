import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { HoldButtonComponent } from '../../shared/ui/hold-button.component';
import { MagneticDirective } from '../../shared/ui/magnetic.directive';

interface MemberItem {
  id: string;
  userId: string | null;
  membershipId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  status: string;
  expiresOnUtc: string;
}

interface PagedMembers {
  items: MemberItem[];
  totalCount: number;
  page: number;
  pageSize: number;
}

@Component({
  selector: 'app-members',
  standalone: true,
  imports: [CommonModule, FormsModule, HoldButtonComponent, MagneticDirective],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <div class="eyebrow"><span class="dot"></span> Directory</div>
          <h1>Library members</h1>
          <p class="subtitle">Manage memberships, statuses, and reader profiles.</p>
        </div>
        <button *ngIf="!selfServiceOnly()" type="button" appMagnetic class="add-btn" (click)="showCreate.set(!showCreate())">
          {{ showCreate() ? 'Close' : '+ New member' }}
        </button>
      </div>

      <div class="alert error" *ngIf="error()">{{ error() }}</div>
      <div class="alert success" *ngIf="info()">{{ info() }}</div>

      <!-- Create member form (Staff) -->
      <form *ngIf="showCreate() && !selfServiceOnly()" (ngSubmit)="createMember()" class="card form-card">
        <h3>Register member</h3>
        <div class="grid-2">
          <label><span>First name</span><input [(ngModel)]="newMember.firstName" name="fn" required /></label>
          <label><span>Last name</span><input [(ngModel)]="newMember.lastName" name="ln" required /></label>
          <label><span>Email</span><input type="email" [(ngModel)]="newMember.email" name="em" required /></label>
          <label><span>Phone</span><input [(ngModel)]="newMember.phone" name="ph" /></label>
        </div>
        <button type="submit" class="save-btn">Create member</button>
      </form>

      <!-- Self-service profile (when logged in as Member without staff directory access) -->
      <div *ngIf="selfServiceOnly()" class="card">
        <h3>My member profile</h3>
        <div *ngIf="ownProfile(); else noProfile">
          <p class="meta">Membership ID: <strong>{{ ownProfile()!.membershipId }}</strong> · Status: <strong>{{ ownProfile()!.status }}</strong></p>
          <form (ngSubmit)="saveOwnProfile()" class="form-card">
            <div class="grid-2">
              <label><span>First name</span><input [(ngModel)]="ownEdit.firstName" name="ofn" required /></label>
              <label><span>Last name</span><input [(ngModel)]="ownEdit.lastName" name="oln" required /></label>
              <label><span>Email</span><input type="email" [(ngModel)]="ownEdit.email" name="oem" required /></label>
              <label><span>Phone</span><input [(ngModel)]="ownEdit.phone" name="oph" /></label>
            </div>
            <button type="submit" class="save-btn">Save profile</button>
          </form>
        </div>
        <ng-template #noProfile>
          <p class="muted">No member profile is linked to your account yet.</p>
        </ng-template>
      </div>

      <!-- Staff member directory -->
      <div *ngIf="!selfServiceOnly()" class="card">
        <div class="toolbar">
          <div class="search-box">
            <span>🔍</span>
            <input [(ngModel)]="search" (ngModelChange)="loadMembers(1)" placeholder="Search by name, email, or ID..." />
          </div>
          <span class="total">{{ totalCount() }} total</span>
        </div>

        <table class="members-table" *ngIf="!loading(); else skel">
          <thead>
            <tr>
              <th>ID</th>
              <th>Name</th>
              <th>Email</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let m of members()">
              <td class="mono">{{ m.membershipId }}</td>
              <td>{{ m.firstName }} {{ m.lastName }}</td>
              <td class="muted">{{ m.email }}</td>
              <td>
                <span class="status-pill" [ngClass]="m.status.toLowerCase()">• {{ m.status }}</span>
              </td>
              <td class="actions">
                <button
                  *ngIf="m.status === 'Active'"
                  type="button"
                  class="mini-btn"
                  (click)="setStatus(m.id, 'Suspended')">
                  Suspend
                </button>
                <button
                  *ngIf="m.status === 'Suspended'"
                  type="button"
                  class="mini-btn"
                  (click)="setStatus(m.id, 'Active')">
                  Reactivate
                </button>
                <app-hold-button
                  *ngIf="m.status !== 'Deactivated'"
                  label="Hold to deactivate"
                  confirmedLabel="✓ Deactivated"
                  (confirmedAction)="setStatus(m.id, 'Deactivated')" />
              </td>
            </tr>
          </tbody>
        </table>

        <ng-template #skel>
          <div class="sk-row" *ngFor="let r of [1,2,3]"></div>
        </ng-template>
      </div>
    </div>
  `,
  styles: [`
    .page { padding: 26px 32px 40px; max-width: 1180px; }
    .page-header { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 20px; }
    .eyebrow { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: #2E6F52; margin-bottom: 6px; }
    .dot { width: 6px; height: 6px; border-radius: 50%; background: #2E6F52; }
    h1 { margin: 0; font-size: 28px; color: #161614; }
    .subtitle { margin: 4px 0 0; font-size: 13.5px; color: #6E6C64; }
    .add-btn, .save-btn {
      background: #122B22; color: #D9F2B4; border: none; border-radius: 999px;
      padding: 10px 18px; font-size: 13.5px; font-weight: 600; cursor: pointer;
    }
    .card { background: #FFFFFF; border: 1px solid #ECEAE4; border-radius: 14px; padding: 20px 22px; margin-bottom: 18px; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 12px 0 16px; }
    label { display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; font-weight: 600; color: #3A3934; }
    input { border: 1px solid #E2DFD7; border-radius: 9px; padding: 8px 10px; font-size: 13.5px; outline: none; }
    .toolbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; }
    .search-box { display: flex; align-items: center; gap: 6px; border: 1px solid #E6E3DC; border-radius: 9px; padding: 6px 10px; width: 260px; }
    .search-box input { border: none; padding: 0; width: 100%; }
    .total, .muted { color: #78766E; font-size: 13px; }
    .mono { font-family: ui-monospace, monospace; font-size: 12.5px; font-weight: 600; }
    .members-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    .members-table th { text-align: left; font-size: 12px; color: #78766E; padding: 10px 8px; border-bottom: 1px solid #ECEAE4; }
    .members-table td { padding: 12px 8px; border-bottom: 1px solid #F3F1EC; }
    .actions { display: flex; gap: 8px; align-items: center; }
    .mini-btn { border: 1px solid #E2DFD7; background: #FAF9F6; border-radius: 8px; padding: 5px 10px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .status-pill { padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
    .status-pill.active { background: #E8F5EC; color: #1E6F43; }
    .status-pill.suspended { background: #FDF1E6; color: #B45309; }
    .status-pill.deactivated, .status-pill.expired { background: #FCECE8; color: #C24124; }
    .alert { padding: 9px 12px; border-radius: 9px; font-size: 13px; margin-bottom: 14px; }
    .alert.error { background: #FCECE8; color: #B42318; }
    .alert.success { background: #E8F5EC; color: #1E6F43; }
    .sk-row { height: 44px; border-radius: 8px; background: #F4F2ED; margin-bottom: 8px; }
  `]
})
export class MembersComponent implements OnInit {
  readonly loading = signal(true);
  readonly selfServiceOnly = signal(false);
  readonly showCreate = signal(false);
  readonly members = signal<MemberItem[]>([]);
  readonly totalCount = signal(0);
  readonly ownProfile = signal<MemberItem | null>(null);
  readonly error = signal<string | null>(null);
  readonly info = signal<string | null>(null);

  search = '';
  newMember = { firstName: '', lastName: '', email: '', phone: '' };
  ownEdit = { firstName: '', lastName: '', email: '', phone: '' };

  constructor(private http: HttpClient) {}

  ngOnInit(): void {
    this.loadMembers(1);
  }

  loadMembers(page: number): void {
    this.loading.set(true);
    this.error.set(null);
    this.http
      .get<PagedMembers>(`/api/members?search=${encodeURIComponent(this.search)}&page=${page}&pageSize=20`)
      .subscribe({
        next: (res) => {
          this.selfServiceOnly.set(false);
          this.members.set(res.items);
          this.totalCount.set(res.totalCount);
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          if (err?.status === 403 || err?.status === 401) {
            this.selfServiceOnly.set(true);
            this.loadOwnProfile();
          } else {
            this.error.set('Could not load members.');
          }
        }
      });
  }

  loadOwnProfile(): void {
    this.http.get<MemberItem>('/api/me/member-profile').subscribe({
      next: (p) => {
        this.ownProfile.set(p);
        this.ownEdit = { firstName: p.firstName, lastName: p.lastName, email: p.email, phone: p.phone };
      },
      error: () => this.ownProfile.set(null)
    });
  }

  createMember(): void {
    this.error.set(null);
    this.http.post<MemberItem>('/api/members', this.newMember).subscribe({
      next: () => {
        this.info.set('Member created.');
        this.newMember = { firstName: '', lastName: '', email: '', phone: '' };
        this.showCreate.set(false);
        this.loadMembers(1);
      },
      error: (err) => this.error.set(err?.error?.error || 'Could not create member.')
    });
  }

  setStatus(id: string, status: string): void {
    this.http.patch<MemberItem>(`/api/members/${id}/status`, { status }).subscribe({
      next: () => this.loadMembers(1),
      error: (err) => this.error.set(err?.error?.error || 'Could not update status.')
    });
  }

  saveOwnProfile(): void {
    this.http.put<MemberItem>('/api/me/member-profile', this.ownEdit).subscribe({
      next: (p) => {
        this.ownProfile.set(p);
        this.info.set('Profile updated.');
      },
      error: (err) => this.error.set(err?.error?.error || 'Could not update profile.')
    });
  }
}
