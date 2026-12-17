import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../core/services/auth.service';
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
          <!-- Delete confirmation modal -->
      <div class="modal-backdrop" *ngIf="deleteTarget() as dt" (click)="deleteTarget.set(null)">
        <div class="modal-card delete-modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <div>
              <h2>Delete {{ dt.isSelf ? 'your profile' : dt.member.firstName + ' ' + dt.member.lastName }}?</h2>
            </div>
            <button type="button" class="close-btn" (click)="deleteTarget.set(null)">✕</button>
          </div>
          <ul class="delete-points">
            <li>Permanently erases the profile, borrow history, holds, fines, and login account.</li>
            <li>Any borrowed or reserved books are marked available again.</li>
            <li>This action cannot be undone.</li>
          </ul>
          <div class="delete-actions">
            <app-hold-button
              class="delete-hold-btn"
              label="Hold to permanently delete"
              confirmedLabel="✓ Deleting..."
              (confirmedAction)="executeDelete()" />
          </div>
        </div>
      </div>
    </div>
        <button *ngIf="!selfServiceOnly()" type="button" appMagnetic class="add-btn" (click)="showCreate.set(!showCreate())">
          {{ showCreate() ? 'Close' : '+ New member' }}
        </button>
        <!-- Delete confirmation modal -->
      <div class="modal-backdrop" *ngIf="deleteTarget() as dt" (click)="deleteTarget.set(null)">
        <div class="modal-card delete-modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <div>
              <h2>Delete {{ dt.isSelf ? 'your profile' : dt.member.firstName + ' ' + dt.member.lastName }}?</h2>
            </div>
            <button type="button" class="close-btn" (click)="deleteTarget.set(null)">✕</button>
          </div>
          <ul class="delete-points">
            <li>Permanently erases the profile, borrow history, holds, fines, and login account.</li>
            <li>Any borrowed or reserved books are marked available again.</li>
            <li>This action cannot be undone.</li>
          </ul>
          <div class="delete-actions">
            <app-hold-button
              class="delete-hold-btn"
              label="Hold to permanently delete"
              confirmedLabel="✓ Deleting..."
              (confirmedAction)="executeDelete()" />
          </div>
        </div>
      </div>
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
          <!-- Delete confirmation modal -->
      <div class="modal-backdrop" *ngIf="deleteTarget() as dt" (click)="deleteTarget.set(null)">
        <div class="modal-card delete-modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <div>
              <h2>Delete {{ dt.isSelf ? 'your profile' : dt.member.firstName + ' ' + dt.member.lastName }}?</h2>
            </div>
            <button type="button" class="close-btn" (click)="deleteTarget.set(null)">✕</button>
          </div>
          <ul class="delete-points">
            <li>Permanently erases the profile, borrow history, holds, fines, and login account.</li>
            <li>Any borrowed or reserved books are marked available again.</li>
            <li>This action cannot be undone.</li>
          </ul>
          <div class="delete-actions">
            <app-hold-button
              class="delete-hold-btn"
              label="Hold to permanently delete"
              confirmedLabel="✓ Deleting..."
              (confirmedAction)="executeDelete()" />
          </div>
        </div>
      </div>
    </div>
        <button type="submit" class="save-btn">Create member</button>
      </form>

      <!-- Self-service profile (when logged in as Member without staff directory access) -->
      <div *ngIf="selfServiceOnly()" class="card">
        <h3>My member profile</h3>
        <div *ngIf="ownProfile(); else noProfile">
          <p class="meta">Membership ID: <strong>{{ ownProfile()!.membershipId }}</strong> · Status: <strong>{{ ownProfile()!.status }}</strong></p>
          <div class="grid-2" style="margin-top:12px;">
            <div class="detail-item"><span class="detail-label">First name</span><span class="detail-value">{{ ownProfile()!.firstName }}</span></div>
            <div class="detail-item"><span class="detail-label">Last name</span><span class="detail-value">{{ ownProfile()!.lastName }}</span></div>
            <div class="detail-item"><span class="detail-label">Email</span><span class="detail-value">{{ ownProfile()!.email }}</span></div>
            <div class="detail-item"><span class="detail-label">Phone</span><span class="detail-value">{{ ownProfile()!.phone || '—' }}</span></div>
            <!-- Delete confirmation modal -->
      <div class="modal-backdrop" *ngIf="deleteTarget() as dt" (click)="deleteTarget.set(null)">
        <div class="modal-card delete-modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <div>
              <h2>Delete {{ dt.isSelf ? 'your profile' : dt.member.firstName + ' ' + dt.member.lastName }}?</h2>
            </div>
            <button type="button" class="close-btn" (click)="deleteTarget.set(null)">✕</button>
          </div>
          <ul class="delete-points">
            <li>Permanently erases the profile, borrow history, holds, fines, and login account.</li>
            <li>Any borrowed or reserved books are marked available again.</li>
            <li>This action cannot be undone.</li>
          </ul>
          <div class="delete-actions">
            <app-hold-button
              class="delete-hold-btn"
              label="Hold to permanently delete"
              confirmedLabel="✓ Deleting..."
              (confirmedAction)="executeDelete()" />
          </div>
        </div>
      </div>
    </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;">
            <p class="muted" style="margin:0;">Contact a librarian to update your email, phone, or membership details.</p>
            <button type="button" class="mini-btn warn" (click)="confirmDelete(ownProfile()!, true)">Delete profile</button>
          </div>

          <h3 style="margin-top:24px;">My borrow history (last 90 days)</h3>
          <div class="empty-state" *ngIf="myBorrows().length === 0">No borrows in the last 90 days.</div>
          <table class="members-table" *ngIf="myBorrows().length > 0">
            <thead>
              <tr>
                <th>Book / Barcode</th>
                <th>Borrowed</th>
                <th>Due date</th>
                <th>Returned</th>
                <th>Renewals</th>
                <th>Fine</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let b of myBorrows()">
                <td>
                  <div class="name">{{ b.bookTitle }}</div>
                  <div class="mono sub">{{ b.barcode }}</div>
                </td>
                <td>{{ b.issuedOnUtc | date:'mediumDate' }}</td>
                <td>{{ b.dueOnUtc | date:'mediumDate' }}</td>
                <td>{{ b.returnedOnUtc ? (b.returnedOnUtc | date:'mediumDate') : '—' }}</td>
                <td>{{ b.renewalCount }}</td>
                <td>{{ b.fineAccumulated > 0 ? (b.currency + ' ' + (b.fineAccumulated | number:'1.2-2')) : '—' }}</td>
                <td><span class="status-pill" [ngClass]="b.status === 'Open' ? 'active' : 'returned'">• {{ b.status === 'Open' ? 'Borrowed' : b.status }}</span></td>
                <td>
                  <button *ngIf="b.status === 'Open'" type="button" class="mini-btn" (click)="requestRenewal(b.id)">Request renewal</button>
                </td>
              </tr>
            </tbody>
          </table>
          <!-- Delete confirmation modal -->
      <div class="modal-backdrop" *ngIf="deleteTarget() as dt" (click)="deleteTarget.set(null)">
        <div class="modal-card delete-modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <div>
              <h2>Delete {{ dt.isSelf ? 'your profile' : dt.member.firstName + ' ' + dt.member.lastName }}?</h2>
            </div>
            <button type="button" class="close-btn" (click)="deleteTarget.set(null)">✕</button>
          </div>
          <ul class="delete-points">
            <li>Permanently erases the profile, borrow history, holds, fines, and login account.</li>
            <li>Any borrowed or reserved books are marked available again.</li>
            <li>This action cannot be undone.</li>
          </ul>
          <div class="delete-actions">
            <app-hold-button
              class="delete-hold-btn"
              label="Hold to permanently delete"
              confirmedLabel="✓ Deleting..."
              (confirmedAction)="executeDelete()" />
          </div>
        </div>
      </div>
    </div>
        <ng-template #noProfile>
          <p class="muted">No member profile is linked to your account yet.</p>
        </ng-template>
        <!-- Delete confirmation modal -->
      <div class="modal-backdrop" *ngIf="deleteTarget() as dt" (click)="deleteTarget.set(null)">
        <div class="modal-card delete-modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <div>
              <h2>Delete {{ dt.isSelf ? 'your profile' : dt.member.firstName + ' ' + dt.member.lastName }}?</h2>
            </div>
            <button type="button" class="close-btn" (click)="deleteTarget.set(null)">✕</button>
          </div>
          <ul class="delete-points">
            <li>Permanently erases the profile, borrow history, holds, fines, and login account.</li>
            <li>Any borrowed or reserved books are marked available again.</li>
            <li>This action cannot be undone.</li>
          </ul>
          <div class="delete-actions">
            <app-hold-button
              class="delete-hold-btn"
              label="Hold to permanently delete"
              confirmedLabel="✓ Deleting..."
              (confirmedAction)="executeDelete()" />
          </div>
        </div>
      </div>
    </div>

      <!-- Staff member directory -->
      <div *ngIf="!selfServiceOnly()" class="card">
        <div class="toolbar">
          <div class="search-box">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color:var(--text-muted,#78766E);flex-shrink:0;" aria-hidden="true">
              <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
            </svg>
            <input [(ngModel)]="search" (ngModelChange)="loadMembers(1)" placeholder="Search by name, email, or ID..." />
            <!-- Delete confirmation modal -->
      <div class="modal-backdrop" *ngIf="deleteTarget() as dt" (click)="deleteTarget.set(null)">
        <div class="modal-card delete-modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <div>
              <h2>Delete {{ dt.isSelf ? 'your profile' : dt.member.firstName + ' ' + dt.member.lastName }}?</h2>
            </div>
            <button type="button" class="close-btn" (click)="deleteTarget.set(null)">✕</button>
          </div>
          <ul class="delete-points">
            <li>Permanently erases the profile, borrow history, holds, fines, and login account.</li>
            <li>Any borrowed or reserved books are marked available again.</li>
            <li>This action cannot be undone.</li>
          </ul>
          <div class="delete-actions">
            <app-hold-button
              class="delete-hold-btn"
              label="Hold to permanently delete"
              confirmedLabel="✓ Deleting..."
              (confirmedAction)="executeDelete()" />
          </div>
        </div>
      </div>
    </div>
          <span class="total">{{ totalCount() }} total</span>
          <!-- Delete confirmation modal -->
      <div class="modal-backdrop" *ngIf="deleteTarget() as dt" (click)="deleteTarget.set(null)">
        <div class="modal-card delete-modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <div>
              <h2>Delete {{ dt.isSelf ? 'your profile' : dt.member.firstName + ' ' + dt.member.lastName }}?</h2>
            </div>
            <button type="button" class="close-btn" (click)="deleteTarget.set(null)">✕</button>
          </div>
          <ul class="delete-points">
            <li>Permanently erases the profile, borrow history, holds, fines, and login account.</li>
            <li>Any borrowed or reserved books are marked available again.</li>
            <li>This action cannot be undone.</li>
          </ul>
          <div class="delete-actions">
            <app-hold-button
              class="delete-hold-btn"
              label="Hold to permanently delete"
              confirmedLabel="✓ Deleting..."
              (confirmedAction)="executeDelete()" />
          </div>
        </div>
      </div>
    </div>

        <table class="members-table" *ngIf="!loading(); else skel">
          <thead>
            <tr>
              <th>ID</th>
              <th>Name</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Status</th>
              <th class="actions-head">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let m of members()">
              <td class="mono">{{ m.membershipId }}</td>
              <td>{{ m.firstName }} {{ m.lastName }}</td>
              <td class="muted">{{ m.email }}</td>
              <td class="mono">{{ m.phone || '—' }}</td>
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
                <button
                  type="button"
                  class="mini-btn"
                  (click)="openHistory(m)">
                  History
                </button>
                <app-hold-button
                  *ngIf="m.status !== 'Deactivated'"
                  label="Hold to deactivate"
                  confirmedLabel="✓ Deactivated"
                  (confirmedAction)="setStatus(m.id, 'Deactivated')" />
                <button
                  type="button"
                  class="mini-btn warn"
                  (click)="confirmDelete(m, false)">
                  Delete
                </button>
              </td>
            </tr>
          </tbody>
        </table>

        <ng-template #skel>
          <div class="sk-row" *ngFor="let r of [1,2,3]"></div>
        </ng-template>
        <!-- Delete confirmation modal -->
      <div class="modal-backdrop" *ngIf="deleteTarget() as dt" (click)="deleteTarget.set(null)">
        <div class="modal-card delete-modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <div>
              <h2>Delete {{ dt.isSelf ? 'your profile' : dt.member.firstName + ' ' + dt.member.lastName }}?</h2>
            </div>
            <button type="button" class="close-btn" (click)="deleteTarget.set(null)">✕</button>
          </div>
          <ul class="delete-points">
            <li>Permanently erases the profile, borrow history, holds, fines, and login account.</li>
            <li>Any borrowed or reserved books are marked available again.</li>
            <li>This action cannot be undone.</li>
          </ul>
          <div class="delete-actions">
            <app-hold-button
              class="delete-hold-btn"
              label="Hold to permanently delete"
              confirmedLabel="✓ Deleting..."
              (confirmedAction)="executeDelete()" />
          </div>
        </div>
      </div>
    </div>

      <!-- Member history modal (for Librarians/Admins) -->
      <div class="modal-backdrop" *ngIf="historyMember() as hm" (click)="historyMember.set(null)">
        <div class="modal-card history-modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <div>
              <div class="eyebrow"><span class="dot"></span> Member History</div>
              <h2>{{ hm.firstName }} {{ hm.lastName }}</h2>
              <p class="sub mono">{{ hm.membershipId }} · {{ hm.email }} · {{ hm.phone || 'No phone' }}</p>
              <!-- Delete confirmation modal -->
      <div class="modal-backdrop" *ngIf="deleteTarget() as dt" (click)="deleteTarget.set(null)">
        <div class="modal-card delete-modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <div>
              <h2>Delete {{ dt.isSelf ? 'your profile' : dt.member.firstName + ' ' + dt.member.lastName }}?</h2>
            </div>
            <button type="button" class="close-btn" (click)="deleteTarget.set(null)">✕</button>
          </div>
          <ul class="delete-points">
            <li>Permanently erases the profile, borrow history, holds, fines, and login account.</li>
            <li>Any borrowed or reserved books are marked available again.</li>
            <li>This action cannot be undone.</li>
          </ul>
          <div class="delete-actions">
            <app-hold-button
              class="delete-hold-btn"
              label="Hold to permanently delete"
              confirmedLabel="✓ Deleting..."
              (confirmedAction)="executeDelete()" />
          </div>
        </div>
      </div>
    </div>
            <button type="button" class="close-btn" (click)="historyMember.set(null)">✕</button>
            <!-- Delete confirmation modal -->
      <div class="modal-backdrop" *ngIf="deleteTarget() as dt" (click)="deleteTarget.set(null)">
        <div class="modal-card delete-modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <div>
              <h2>Delete {{ dt.isSelf ? 'your profile' : dt.member.firstName + ' ' + dt.member.lastName }}?</h2>
            </div>
            <button type="button" class="close-btn" (click)="deleteTarget.set(null)">✕</button>
          </div>
          <ul class="delete-points">
            <li>Permanently erases the profile, borrow history, holds, fines, and login account.</li>
            <li>Any borrowed or reserved books are marked available again.</li>
            <li>This action cannot be undone.</li>
          </ul>
          <div class="delete-actions">
            <app-hold-button
              class="delete-hold-btn"
              label="Hold to permanently delete"
              confirmedLabel="✓ Deleting..."
              (confirmedAction)="executeDelete()" />
          </div>
        </div>
      </div>
    </div>

          <div *ngIf="historyLoading()" class="sk-row"></div>

          <ng-container *ngIf="!historyLoading()">
            <h4>Borrows ({{ historyBorrows().length }})</h4>
            <div class="empty-state" *ngIf="historyBorrows().length === 0">No borrow history.</div>
            <table class="members-table" *ngIf="historyBorrows().length > 0">
              <thead><tr><th>Book / Barcode</th><th>Borrowed</th><th>Due</th><th>Returned</th><th>Fine</th><th>Status</th></tr></thead>
              <tbody>
                <tr *ngFor="let b of historyBorrows()">
                  <td><div class="name">{{ b.bookTitle }}</div><div class="mono sub">{{ b.barcode }}</div></td>
                  <td>{{ b.issuedOnUtc | date:'mediumDate' }}</td>
                  <td>{{ b.dueOnUtc | date:'mediumDate' }}</td>
                  <td>{{ b.returnedOnUtc ? (b.returnedOnUtc | date:'mediumDate') : '—' }}</td>
                  <td>{{ b.fineAccumulated > 0 ? (b.currency + ' ' + (b.fineAccumulated | number:'1.2-2')) : '—' }}</td>
                  <td><span class="status-pill" [ngClass]="b.status === 'Open' ? 'active' : 'returned'">• {{ b.status === 'Open' ? 'Borrowed' : b.status }}</span></td>
                </tr>
              </tbody>
            </table>

            <h4 style="margin-top:18px;">Fines ({{ historyFines().length }})</h4>
            <div class="empty-state" *ngIf="historyFines().length === 0">No fines recorded.</div>
            <table class="members-table" *ngIf="historyFines().length > 0">
              <thead><tr><th>Reason</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead>
              <tbody>
                <tr *ngFor="let f of historyFines()">
                  <td><div class="name">{{ f.reason }}</div><div class="sub" *ngIf="f.notes">{{ f.notes }}</div></td>
                  <td>₹{{ f.amount | number:'1.2-2' }}</td>
                  <td>₹{{ f.paidAmount | number:'1.2-2' }}</td>
                  <td class="name">₹{{ f.balanceRemaining | number:'1.2-2' }}</td>
                  <td><span class="status-pill" [ngClass]="f.status.toLowerCase()">• {{ f.status }}</span></td>
                </tr>
              </tbody>
            </table>

            <h4 style="margin-top:18px;">Holds ({{ historyHolds().length }})</h4>
            <div class="empty-state" *ngIf="historyHolds().length === 0">No holds recorded.</div>
            <table class="members-table" *ngIf="historyHolds().length > 0">
              <thead><tr><th>Book</th><th>Placed</th><th>Assigned Copy</th><th>Status</th></tr></thead>
              <tbody>
                <tr *ngFor="let h of historyHolds()">
                  <td class="name">{{ h.bookTitle }}</td>
                  <td>{{ h.placedOnUtc | date:'mediumDate' }}</td>
                  <td class="mono">{{ h.assignedBarcode || '—' }}</td>
                  <td><span class="status-pill" [ngClass]="h.status.toLowerCase()">• {{ h.status }}</span></td>
                </tr>
              </tbody>
            </table>
          </ng-container>
          <!-- Delete confirmation modal -->
      <div class="modal-backdrop" *ngIf="deleteTarget() as dt" (click)="deleteTarget.set(null)">
        <div class="modal-card delete-modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <div>
              <h2>Delete {{ dt.isSelf ? 'your profile' : dt.member.firstName + ' ' + dt.member.lastName }}?</h2>
            </div>
            <button type="button" class="close-btn" (click)="deleteTarget.set(null)">✕</button>
          </div>
          <ul class="delete-points">
            <li>Permanently erases the profile, borrow history, holds, fines, and login account.</li>
            <li>Any borrowed or reserved books are marked available again.</li>
            <li>This action cannot be undone.</li>
          </ul>
          <div class="delete-actions">
            <app-hold-button
              class="delete-hold-btn"
              label="Hold to permanently delete"
              confirmedLabel="✓ Deleting..."
              (confirmedAction)="executeDelete()" />
          </div>
        </div>
      </div>
    </div>
        <!-- Delete confirmation modal -->
      <div class="modal-backdrop" *ngIf="deleteTarget() as dt" (click)="deleteTarget.set(null)">
        <div class="modal-card delete-modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <div>
              <h2>Delete {{ dt.isSelf ? 'your profile' : dt.member.firstName + ' ' + dt.member.lastName }}?</h2>
            </div>
            <button type="button" class="close-btn" (click)="deleteTarget.set(null)">✕</button>
          </div>
          <ul class="delete-points">
            <li>Permanently erases the profile, borrow history, holds, fines, and login account.</li>
            <li>Any borrowed or reserved books are marked available again.</li>
            <li>This action cannot be undone.</li>
          </ul>
          <div class="delete-actions">
            <app-hold-button
              class="delete-hold-btn"
              label="Hold to permanently delete"
              confirmedLabel="✓ Deleting..."
              (confirmedAction)="executeDelete()" />
          </div>
        </div>
      </div>
    </div>
      <!-- Delete confirmation modal -->
      <div class="modal-backdrop" *ngIf="deleteTarget() as dt" (click)="deleteTarget.set(null)">
        <div class="modal-card delete-modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <div>
              <h2>Delete {{ dt.isSelf ? 'your profile' : dt.member.firstName + ' ' + dt.member.lastName }}?</h2>
            </div>
            <button type="button" class="close-btn" (click)="deleteTarget.set(null)">✕</button>
          </div>
          <ul class="delete-points">
            <li>Permanently erases the profile, borrow history, holds, fines, and login account.</li>
            <li>Any borrowed or reserved books are marked available again.</li>
            <li>This action cannot be undone.</li>
          </ul>
          <div class="delete-actions">
            <app-hold-button
              class="delete-hold-btn"
              label="Hold to permanently delete"
              confirmedLabel="✓ Deleting..."
              (confirmedAction)="executeDelete()" />
          </div>
        </div>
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
    .actions { display: flex; gap: 8px; align-items: center; justify-content: flex-end; }
    .actions-head { text-align: right !important; }
    .mini-btn { border: 1px solid #E2DFD7; background: #FAF9F6; border-radius: 8px; padding: 5px 10px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .mini-btn.warn { color: #B42318; border-color: #F2C6BC; background: #FFF6F4; }
    .status-pill { padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
    .status-pill.active { background: #E8F5EC; color: #1E6F43; }
    .status-pill.suspended { background: #FDF1E6; color: #B45309; }
    .status-pill.deactivated, .status-pill.expired { background: #FCECE8; color: #C24124; }
    .alert { padding: 9px 12px; border-radius: 9px; font-size: 13px; margin-bottom: 14px; }
    .alert.error { background: #FCECE8; color: #B42318; }
    .alert.success { background: #E8F5EC; color: #1E6F43; }
    .sk-row { height: 44px; border-radius: 8px; background: #F4F2ED; margin-bottom: 8px; }
    .detail-item { background: var(--bg-surface, #FAF9F6); border: 1px solid var(--border-color, #ECEAE4); border-radius: 10px; padding: 10px 14px; display: flex; flex-direction: column; gap: 4px; }
    .detail-label { font-size: 11.5px; color: var(--text-muted, #78766E); font-weight: 600; }
    .detail-value { font-size: 14px; font-weight: 600; color: var(--text-primary, #161614); }
    .empty-state { padding: 18px 14px; text-align: center; color: var(--text-muted, #6E6C64); font-size: 13.5px; background: var(--bg-surface, #FAF9F6); border: 1px dashed var(--border-color, #E2DFD7); border-radius: 10px; }
    .modal-backdrop { position: fixed; inset: 0; background: rgba(16, 20, 18, 0.5); display: flex; align-items: center; justify-content: center; z-index: 60; padding: 20px; }
    .modal-card { background: var(--bg-card, #FFFFFF); border: 1px solid var(--border-color, #ECEAE4); border-radius: 16px; padding: 24px; box-shadow: 0 20px 50px rgba(0,0,0,0.22); }
    .modal-card.history-modal { max-width: 820px; width: 100%; max-height: 85vh; overflow-y: auto; }
    .modal-card.delete-modal { max-width: 440px; width: 100%; }
    .delete-points { margin: 0 0 20px; padding-left: 18px; color: var(--text-muted, #6E6C64); font-size: 13.5px; line-height: 1.65; }
    .delete-points li + li { margin-top: 6px; }
    .delete-actions { display: flex; justify-content: stretch; margin-top: 4px; }
    .delete-hold-btn { width: 100%; display: block; }
    :host ::ng-deep .delete-hold-btn .hold-btn { width: 100%; padding: 12px 18px; font-size: 14px; font-weight: 700; justify-content: center; }
    .modal-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 16px; }
    .modal-header h2 { margin: 2px 0 4px; font-size: 20px; }
    .close-btn { border: 1px solid var(--border-color, #E2DFD7); background: var(--bg-surface, #FAF9F6); color: var(--text-primary, #161614); border-radius: 8px; width: 32px; height: 32px; cursor: pointer; font-weight: 700; }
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

  constructor(private http: HttpClient, private auth: AuthService) {}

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
        this.http.get<{ items: any[] }>('/api/me/borrows?page=1&pageSize=30').subscribe({
          next: (res) => this.myBorrows.set(res.items),
          error: () => {}
        });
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

  readonly myBorrows = signal<{
    id: string;
    bookTitle: string;
    barcode: string;
    issuedOnUtc: string;
    dueOnUtc: string;
    returnedOnUtc: string | null;
    renewalCount: number;
    fineAccumulated: number;
    currency: string;
    status: string;
  }[]>([]);

  readonly historyMember = signal<MemberItem | null>(null);
  readonly historyLoading = signal(false);
  readonly historyBorrows = signal<any[]>([]);
  readonly historyFines = signal<any[]>([]);
  readonly historyHolds = signal<any[]>([]);

  readonly deleteTarget = signal<{ member: MemberItem; isSelf: boolean } | null>(null);
  readonly deleting = signal(false);

  confirmDelete(member: MemberItem, isSelf: boolean): void {
    this.deleteTarget.set({ member, isSelf });
  }

  executeDelete(): void {
    const target = this.deleteTarget();
    if (!target) return;
    this.deleting.set(true);
    const url = target.isSelf ? '/api/me/member-profile' : `/api/members/${target.member.id}`;
    this.http.delete(url).subscribe({
      next: () => {
        this.deleting.set(false);
        this.deleteTarget.set(null);
        if (target.isSelf) {
          this.auth.clearTokens();
        } else {
          this.info.set('Member profile and all associated data permanently deleted.');
          this.loadMembers(1);
        }
      },
      error: (err) => {
        this.deleting.set(false);
        this.deleteTarget.set(null);
        this.error.set(err?.error?.detail || 'Could not delete profile.');
      }
    });
  }

  openHistory(m: MemberItem): void {
    this.historyMember.set(m);
    this.historyLoading.set(true);
    this.historyBorrows.set([]);
    this.historyFines.set([]);
    this.historyHolds.set([]);

    this.http.get<{ items: any[] }>(`/api/members/${m.id}/loans?page=1&pageSize=50`).subscribe({
      next: (res) => { this.historyBorrows.set(res.items); this.historyLoading.set(false); },
      error: () => this.historyLoading.set(false)
    });
    this.http.get<{ items: any[] }>(`/api/members/${m.id}/fines?page=1&pageSize=50`).subscribe({
      next: (res) => this.historyFines.set(res.items),
      error: () => {}
    });
    this.http.get<{ items: any[] }>(`/api/holds?memberId=${m.id}&page=1&pageSize=50`).subscribe({
      next: (res) => this.historyHolds.set(res.items),
      error: () => {}
    });
  }

  requestRenewal(loanId: string): void {
    this.error.set(null);
    this.info.set(null);
    this.http.post(`/api/me/borrows/${loanId}/renew-request`, {}).subscribe({
      next: () => this.info.set('Renewal request sent to librarian.'),
      error: (err) => this.error.set(err?.error?.detail || 'Could not request renewal.')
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
