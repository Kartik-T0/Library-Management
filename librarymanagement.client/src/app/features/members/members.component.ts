import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { HoldButtonComponent } from '../../shared/ui/hold-button.component';
import { MagneticDirective } from '../../shared/ui/magnetic.directive';
import { PillSelectComponent, PillSelectOption } from '../../shared/ui/pill-select.component';
import { SkeletonComponent } from '../../shared/ui/skeleton.component';
import { LoadingButtonDirective } from '../../shared/ui/loading-button.directive';

interface MemberItem {
  id: string;
  userId: string | null;
  membershipId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  status: string;
  role?: string;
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
  imports: [CommonModule, FormsModule, HoldButtonComponent, MagneticDirective, PillSelectComponent, SkeletonComponent, LoadingButtonDirective],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <div class="eyebrow"><span class="dot"></span> {{ themeService.t('Directory', 'निर्देशिका') }}</div>
          <h1>{{ selfServiceOnly() ? themeService.t('My profile', 'मेरी प्रोफ़ाइल') : themeService.t('Library members', 'पुस्तकालय सदस्य') }}</h1>
          <p class="subtitle">{{ themeService.t('Manage memberships, statuses, and reader profiles — click any member to edit details.', 'सदस्यता, स्थिति और पाठक प्रोफ़ाइल प्रबंधित करें — विवरण संपादित करने के लिए किसी भी सदस्य पर क्लिक करें।') }}</p>
        </div>
        <button *ngIf="!selfServiceOnly()" type="button" appMagnetic class="add-btn" (click)="showCreate.set(!showCreate())">
          {{ showCreate() ? themeService.t('Close', 'बंद करें') : themeService.t('+ New member', '+ नया सदस्य') }}
        </button>
      </div>

      <div class="alert error" *ngIf="error()">
        <span>{{ error() }}</span>
        <button *ngIf="!selfServiceOnly()" type="button" class="mini-btn" style="margin-left:10px;" (click)="loadMembers(page())">{{ themeService.t('Retry', 'पुनः प्रयास करें') }}</button>
      </div>
      <div class="alert success" *ngIf="info()">{{ info() }}</div>

      <!-- Create member form (Staff) -->
      <form *ngIf="showCreate() && !selfServiceOnly()" (ngSubmit)="createMember()" class="card form-card" novalidate>
        <h3>{{ auth.hasPermission('tenant.manage') ? themeService.t('Register member or staff', 'सदस्य या स्टाफ़ पंजीकृत करें') : themeService.t('Register member', 'सदस्य पंजीकृत करें') }}</h3>
        <div class="grid-2">
          <label>
            <span class="field-label">{{ themeService.t('First name', 'पहला नाम') }} *</span>
            <input [(ngModel)]="newMember.firstName" name="fn" required placeholder="First name" />
          </label>
          <label>
            <span class="field-label">{{ themeService.t('Last name', 'उपनाम') }} *</span>
            <input [(ngModel)]="newMember.lastName" name="ln" required placeholder="Last name" />
          </label>
          <label>
            <span class="field-label">{{ themeService.t('Email', 'ईमेल') }} *</span>
            <input
              type="email"
              [(ngModel)]="newMember.email"
              name="em"
              required
              placeholder="name@domain.com"
              [class.input-invalid]="newMember.email.trim().length > 0 && !isValidEmail(newMember.email)" />
            <span class="field-hint error" *ngIf="newMember.email.trim().length > 0 && !isValidEmail(newMember.email)">
              {{ themeService.t('Must include @ and a valid domain (e.g. name@domain.com)', 'मान्य ईमेल दर्ज करें (जैसे name@domain.com)') }}
            </span>
          </label>
          <label>
            <span class="field-label">{{ themeService.t('Phone (10 digits)', 'फ़ोन (10 अंक)') }} *</span>
            <input
              type="tel"
              inputmode="numeric"
              maxlength="10"
              minlength="10"
              pattern="[0-9]{10}"
              [ngModel]="newMember.phone"
              (input)="onPhoneInput($event)"
              name="ph"
              required
              placeholder="10-digit mobile number"
              [class.input-invalid]="newMember.phone.length > 0 && newMember.phone.length !== 10" />
            <span class="field-hint error" *ngIf="newMember.phone.length > 0 && newMember.phone.length !== 10">
              {{ themeService.t('Phone number must be 10 digits', 'फ़ोन नंबर 10 अंकों का होना चाहिए') }}
            </span>
          </label>
          <label>
            <span class="field-label">{{ themeService.t('Initial password (optional)', 'प्रारंभिक पासवर्ड (वैकल्पिक)') }}</span>
            <input type="password" [(ngModel)]="newMember.password" name="pw" placeholder="Defaults to Password123 if blank" />
          </label>
          <div class="form-field" *ngIf="auth.hasPermission('tenant.manage')">
            <span class="field-label">{{ themeService.t('Role', 'भूमिका') }}</span>
            <app-pill-select
              [options]="roleSelectOptions"
              [value]="newMember.role"
              (valueChange)="newMember.role = $event"
              [placeholder]="themeService.t('Select role (default: Member)...', 'भूमिका चुनें...')"
              searchPlaceholder="Search role..."
              [fullWidth]="true"
              [fieldStyle]="true"
              [searchable]="true"
              [clearable]="true"
              ariaLabel="Select user role" />
          </div>
        </div>
        <button type="submit" class="save-btn" [appLoading]="creatingMember()" [disabled]="!canSubmitNewMember()">{{ themeService.t('Create account', 'खाता बनाएं') }}</button>
      </form>

      <!-- Self-service profile (when logged in as Member without staff directory access) -->
      <div *ngIf="selfServiceOnly()" class="card">
        <div class="self-head">
          <h3>{{ themeService.t('My member profile', 'मेरी सदस्य प्रोफ़ाइल') }}</h3>
          <div class="self-head-actions" *ngIf="ownProfile()">
            <button
              *ngIf="!editingOwnProfile()"
              type="button"
              class="mini-btn"
              (click)="startEditOwnProfile()">
              {{ themeService.t('Edit details', 'विवरण संपादित करें') }}
            </button>
            <button
              *ngIf="!changingOwnPassword()"
              type="button"
              class="mini-btn"
              (click)="startChangeOwnPassword()">
              {{ themeService.t('Change password', 'पासवर्ड बदलें') }}
            </button>
          </div>
        </div>
        <div *ngIf="ownProfile(); else noProfile">
          <p class="meta">
            {{ themeService.t('Membership ID:', 'सदस्यता आईडी:') }} <strong>{{ ownProfile()!.membershipId }}</strong>
            · {{ themeService.t('Status:', 'स्थिति:') }} <strong>{{ ownProfile()!.status }}</strong>
            · {{ themeService.t('Valid until:', 'वैधता:') }} <strong>{{ ownProfile()!.expiresOnUtc | date:'mediumDate' }}</strong>
          </p>

          <!-- Read-only profile view -->
          <div class="grid-2" style="margin-top:12px;" *ngIf="!editingOwnProfile()">
            <div class="detail-item"><span class="detail-label">{{ themeService.t('First name', 'पहला नाम') }}</span><span class="detail-value">{{ ownProfile()!.firstName }}</span></div>
            <div class="detail-item"><span class="detail-label">{{ themeService.t('Last name', 'उपनाम') }}</span><span class="detail-value">{{ ownProfile()!.lastName }}</span></div>
            <div class="detail-item"><span class="detail-label">{{ themeService.t('Email', 'ईमेल') }}</span><span class="detail-value">{{ ownProfile()!.email }}</span></div>
            <div class="detail-item"><span class="detail-label">{{ themeService.t('Phone', 'फ़ोन') }}</span><span class="detail-value">{{ ownProfile()!.phone || '—' }}</span></div>
          </div>

          <!-- Inline edit profile form -->
          <form *ngIf="editingOwnProfile()" (ngSubmit)="saveOwnProfile()" class="self-edit-box" novalidate>
            <div class="grid-2">
              <label>
                <span class="field-label">{{ themeService.t('First name', 'पहला नाम') }} *</span>
                <input [(ngModel)]="ownEdit.firstName" name="ofn" required />
              </label>
              <label>
                <span class="field-label">{{ themeService.t('Last name', 'उपनाम') }} *</span>
                <input [(ngModel)]="ownEdit.lastName" name="oln" required />
              </label>
              <label>
                <span class="field-label">{{ themeService.t('Email', 'ईमेल') }} *</span>
                <input
                  type="email"
                  [(ngModel)]="ownEdit.email"
                  name="oem"
                  required
                  [class.input-invalid]="ownEdit.email.trim().length > 0 && !isValidEmail(ownEdit.email)" />
                <span class="field-hint error" *ngIf="ownEdit.email.trim().length > 0 && !isValidEmail(ownEdit.email)">
                  {{ themeService.t('Must include @ and a valid domain (e.g. name@domain.com)', 'मान्य ईमेल दर्ज करें (जैसे name@domain.com)') }}
                </span>
              </label>
              <label>
                <span class="field-label">{{ themeService.t('Phone (10 digits)', 'फ़ोन (10 अंक)') }} *</span>
                <input
                  type="tel"
                  inputmode="numeric"
                  maxlength="10"
                  minlength="10"
                  pattern="[0-9]{10}"
                  [ngModel]="ownEdit.phone"
                  (input)="onOwnPhoneInput($event)"
                  name="oph"
                  required
                  placeholder="10-digit mobile number"
                  [class.input-invalid]="ownEdit.phone.length > 0 && ownEdit.phone.length !== 10" />
                <span class="field-hint error" *ngIf="ownEdit.phone.length > 0 && ownEdit.phone.length !== 10">
                  {{ themeService.t('Phone number must be 10 digits', 'फ़ोन नंबर 10 अंकों का होना चाहिए') }}
                </span>
              </label>
            </div>
            <div class="edit-modal-actions">
              <button type="button" class="mini-btn" (click)="cancelEditOwnProfile()">{{ themeService.t('Cancel', 'रद्द करें') }}</button>
              <button type="submit" class="save-btn" [appLoading]="savingOwnProfile()" [disabled]="savingOwnProfile() || !canSubmitOwnProfile()">
                {{ themeService.t('Save changes', 'परिवर्तन सहेजें') }}
              </button>
            </div>
          </form>

          <!-- Inline change password form -->
          <form *ngIf="changingOwnPassword()" (ngSubmit)="saveOwnPassword()" class="self-edit-box" novalidate>
            <h4 style="margin:0 0 8px;">{{ themeService.t('Change password', 'पासवर्ड बदलें') }}</h4>
            <div class="grid-2">
              <label class="full-span">
                <span class="field-label">{{ themeService.t('Current password', 'वर्तमान पासवर्ड') }} *</span>
                <input type="password" [(ngModel)]="ownPasswordForm.currentPassword" name="ocpw" required />
              </label>
              <label>
                <span class="field-label">{{ themeService.t('New password', 'नया पासवर्ड') }} *</span>
                <input type="password" [(ngModel)]="ownPasswordForm.newPassword" name="onpw" required placeholder="Min 8 chars, digit & uppercase" />
              </label>
              <label>
                <span class="field-label">{{ themeService.t('Confirm new password', 'नए पासवर्ड की पुष्टि करें') }} *</span>
                <input
                  type="password"
                  [(ngModel)]="ownPasswordForm.confirmPassword"
                  name="ocnpw"
                  required
                  [class.input-invalid]="ownPasswordForm.confirmPassword.length > 0 && ownPasswordForm.newPassword !== ownPasswordForm.confirmPassword" />
                <span class="field-hint error" *ngIf="ownPasswordForm.confirmPassword.length > 0 && ownPasswordForm.newPassword !== ownPasswordForm.confirmPassword">
                  {{ themeService.t('Passwords do not match', 'पासवर्ड मेल नहीं खाते') }}
                </span>
              </label>
            </div>
            <div class="edit-modal-actions">
              <button type="button" class="mini-btn" (click)="cancelChangeOwnPassword()">{{ themeService.t('Cancel', 'रद्द करें') }}</button>
              <button
                type="submit"
                class="save-btn"
                [appLoading]="savingOwnPassword()"
                [disabled]="savingOwnPassword() || !ownPasswordForm.currentPassword || ownPasswordForm.newPassword.length < 8 || ownPasswordForm.newPassword !== ownPasswordForm.confirmPassword">
                {{ themeService.t('Update password', 'पासवर्ड अपडेट करें') }}
              </button>
            </div>
          </form>

          <div class="self-footer">
            <p class="muted" style="margin:0;">{{ themeService.t('Keep your contact details up to date for hold pickup and due-date notices.', 'आरक्षण और नियत तिथि सूचनाओं के लिए अपना संपर्क विवरण अपडेट रखें।') }}</p>
            <button type="button" class="mini-btn warn" (click)="confirmDelete(ownProfile()!, true)">{{ themeService.t('Delete profile', 'प्रोफ़ाइल हटाएं') }}</button>
          </div>

          <h3 style="margin-top:24px;">Books you have borrowed (last 90 days)</h3>
          <div class="empty-state" *ngIf="myBorrows().length === 0">You haven't borrowed any books in the last 90 days.</div>
          <table class="members-table resp-table" *ngIf="myBorrows().length > 0">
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
                <td data-label="Book">
                  <div>
                    <div class="name">{{ b.bookTitle }}</div>
                    <div class="mono sub">{{ b.barcode }}</div>
                  </div>
                </td>
                <td data-label="Borrowed">{{ b.issuedOnUtc | date:'mediumDate' }}</td>
                <td data-label="Due date">
                  {{ b.dueOnUtc | date:'mediumDate' }}
                  <div class="due-note" *ngIf="b.status === 'Open'">{{ dueNote(b.dueOnUtc) }}</div>
                </td>
                <td data-label="Returned">{{ b.returnedOnUtc ? (b.returnedOnUtc | date:'mediumDate') : '—' }}</td>
                <td data-label="Renewals">{{ b.renewalCount }}</td>
                <td data-label="Fine">{{ b.fineAccumulated > 0 ? (b.currency + ' ' + (b.fineAccumulated | number:'1.2-2')) : '—' }}</td>
                <td data-label="Status"><span class="status-pill" [ngClass]="b.status === 'Open' ? 'active' : 'returned'">• {{ b.status === 'Open' ? 'Borrowed' : b.status }}</span></td>
                <td class="actions" [class.empty-actions]="b.status !== 'Open'">
                  <button *ngIf="b.status === 'Open'" type="button" class="mini-btn" (click)="requestRenewal(b.id)">Request renewal</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <ng-template #noProfile>
          <p class="muted">No member profile is linked to your account yet.</p>
        </ng-template>
      </div>

      <!-- Staff member directory -->
      <div *ngIf="!selfServiceOnly()" class="card">
        <div class="toolbar">
          <div class="search-box">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color:var(--text-muted,#78766E);flex-shrink:0;" aria-hidden="true">
              <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
            </svg>
            <input [(ngModel)]="search" (ngModelChange)="loadMembers(1)" [placeholder]="themeService.t('Search by name, email, or ID...', 'नाम, ईमेल या आईडी से खोजें...')" />
          </div>
          <div class="role-filter-pills" *ngIf="auth.hasPermission('tenant.manage')">
            <button type="button" class="filter-pill" [class.active]="roleFilter() === ''" (click)="setRoleFilter('')">{{ themeService.t('All', 'सभी') }}</button>
            <button type="button" class="filter-pill" [class.active]="roleFilter() === 'Member'" (click)="setRoleFilter('Member')">{{ themeService.t('Members', 'सदस्य') }}</button>
            <button type="button" class="filter-pill" [class.active]="roleFilter() === 'Librarian'" (click)="setRoleFilter('Librarian')">{{ themeService.t('Librarians', 'लाइब्रेरियन') }}</button>
            <button type="button" class="filter-pill" [class.active]="roleFilter() === 'TenantAdmin'" (click)="setRoleFilter('TenantAdmin')">{{ themeService.t('Admins', 'एडमिन') }}</button>
          </div>
          <span class="total">{{ totalCount() }} {{ themeService.t('total', 'कुल') }}</span>
        </div>

        <div class="table-wrap" *ngIf="!loading(); else skel">
          <table class="members-table resp-table">
          <thead>
            <tr>
              <th>{{ themeService.t('ID', 'आईडी') }}</th>
              <th>{{ themeService.t('Name', 'नाम') }}</th>
              <th>{{ themeService.t('Email', 'ईमेल') }}</th>
              <th>{{ themeService.t('Phone', 'फ़ोन') }}</th>
              <th>{{ themeService.t('Role', 'भूमिका') }}</th>
              <th>{{ themeService.t('Status', 'स्थिति') }}</th>
              <th class="actions-head">{{ themeService.t('Actions', 'कार्रवाई') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let m of members()" [class.clickable-row]="canEditMember(m)" (click)="onMemberRowClick(m)">
              <td data-label="ID" class="mono">{{ m.membershipId }}</td>
              <td data-label="Name" class="name">{{ m.firstName }} {{ m.lastName }}</td>
              <td data-label="Email" class="muted break-cell">{{ m.email }}</td>
              <td data-label="Phone" class="mono">{{ m.phone || '—' }}</td>
              <td data-label="Role">
                <span class="role-pill" [ngClass]="(m.role || 'Member').toLowerCase()">{{ formatRole(m.role) }}</span>
              </td>
              <td data-label="Status">
                <span class="status-pill" [ngClass]="m.status.toLowerCase()">• {{ m.status }}</span>
              </td>
              <td class="actions" (click)="$event.stopPropagation()">
                <div class="actions-wrap">
                <button
                  *ngIf="canEditMember(m)"
                  type="button"
                  class="mini-btn"
                  (click)="openEditMember(m)">
                  {{ themeService.t('Edit', 'संपादित करें') }}
                </button>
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
                  *ngIf="canDeleteMember(m)"
                  type="button"
                  class="mini-btn warn"
                  (click)="confirmDelete(m, false)">
                  Delete
                </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        </div>

        <div class="pager" *ngIf="!loading() && totalPages() > 1">
          <span class="muted">
            Showing page {{ page() }} of {{ totalPages() }} ({{ totalCount() }} total)
          </span>
          <div class="pager-btns">
            <button type="button" class="page-btn" [disabled]="page() <= 1" (click)="loadMembers(page() - 1)">Previous</button>
            <button type="button" class="page-btn" [disabled]="page() >= totalPages()" (click)="loadMembers(page() + 1)">Next</button>
          </div>
        </div>

        <ng-template #skel>
          <app-skeleton shape="table" [count]="5" [columns]="6"></app-skeleton>
        </ng-template>
      </div>

      <!-- Member history modal (for Librarians/Admins) -->
      <div class="modal-backdrop" *ngIf="historyMember() as hm" (click)="historyMember.set(null)">
        <div class="modal-card history-modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <div>
              <div class="eyebrow"><span class="dot"></span> Member History</div>
              <h2>{{ hm.firstName }} {{ hm.lastName }}</h2>
              <p class="sub mono">{{ hm.membershipId }} · {{ hm.email }} · {{ hm.phone || 'No phone' }}</p>
            </div>
            <button type="button" class="close-btn" (click)="historyMember.set(null)">✕</button>
          </div>

          <div *ngIf="historyLoading()" class="sk-row"></div>

          <ng-container *ngIf="!historyLoading()">
            <h4>Borrows ({{ historyBorrows().length }})</h4>
            <div class="empty-state" *ngIf="historyBorrows().length === 0">No borrow history.</div>
            <table class="members-table resp-table" *ngIf="historyBorrows().length > 0">
              <thead><tr><th>Book / Barcode</th><th>Borrowed</th><th>Due</th><th>Returned</th><th>Fine</th><th>Status</th></tr></thead>
              <tbody>
                <tr *ngFor="let b of historyBorrows()">
                  <td data-label="Book"><div><div class="name">{{ b.bookTitle }}</div><div class="mono sub">{{ b.barcode }}</div></div></td>
                  <td data-label="Borrowed">{{ b.issuedOnUtc | date:'mediumDate' }}</td>
                  <td data-label="Due">{{ b.dueOnUtc | date:'mediumDate' }}</td>
                  <td data-label="Returned">{{ b.returnedOnUtc ? (b.returnedOnUtc | date:'mediumDate') : '—' }}</td>
                  <td data-label="Fine">{{ b.fineAccumulated > 0 ? (b.currency + ' ' + (b.fineAccumulated | number:'1.2-2')) : '—' }}</td>
                  <td data-label="Status"><span class="status-pill" [ngClass]="b.status === 'Open' ? 'active' : 'returned'">• {{ b.status === 'Open' ? 'Borrowed' : b.status }}</span></td>
                </tr>
              </tbody>
            </table>

            <h4 style="margin-top:18px;">Fines ({{ historyFines().length }})</h4>
            <div class="empty-state" *ngIf="historyFines().length === 0">No fines recorded.</div>
            <table class="members-table resp-table" *ngIf="historyFines().length > 0">
              <thead><tr><th>Reason</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead>
              <tbody>
                <tr *ngFor="let f of historyFines()">
                  <td data-label="Reason"><div><div class="name">{{ f.reason }}</div><div class="sub" *ngIf="f.notes">{{ f.notes }}</div></div></td>
                  <td data-label="Total">₹{{ f.amount | number:'1.2-2' }}</td>
                  <td data-label="Paid">₹{{ f.paidAmount | number:'1.2-2' }}</td>
                  <td data-label="Balance" class="name">₹{{ f.balanceRemaining | number:'1.2-2' }}</td>
                  <td data-label="Status"><span class="status-pill" [ngClass]="f.status.toLowerCase()">• {{ f.status }}</span></td>
                </tr>
              </tbody>
            </table>

            <h4 style="margin-top:18px;">Holds ({{ historyHolds().length }})</h4>
            <div class="empty-state" *ngIf="historyHolds().length === 0">No holds recorded.</div>
            <table class="members-table resp-table" *ngIf="historyHolds().length > 0">
              <thead><tr><th>Book</th><th>Placed</th><th>Assigned Copy</th><th>Status</th></tr></thead>
              <tbody>
                <tr *ngFor="let h of historyHolds()">
                  <td data-label="Book" class="name">{{ h.bookTitle }}</td>
                  <td data-label="Placed">{{ h.placedOnUtc | date:'mediumDate' }}</td>
                  <td data-label="Copy" class="mono">{{ h.assignedBarcode || '—' }}</td>
                  <td data-label="Status"><span class="status-pill" [ngClass]="h.status.toLowerCase()">• {{ h.status }}</span></td>
                </tr>
              </tbody>
            </table>
          </ng-container>
        </div>
      </div>
      <!-- Edit member modal -->
      <div class="modal-backdrop" *ngIf="editingMember() as em" >
        <div class="modal-card edit-member-modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <div>
              <div class="eyebrow"><span class="dot"></span> {{ themeService.t('Edit Member', 'सदस्य संपादित करें') }}</div>
              <h2>{{ em.firstName }} {{ em.lastName }}</h2>
              <p class="sub mono">{{ em.membershipId }} · {{ em.status }}</p>
            </div>
            <button type="button" class="close-btn" (click)="closeEditMember()">✕</button>
          </div>

          <div class="alert error" *ngIf="editError()">{{ editError() }}</div>

          <form (ngSubmit)="saveEditMember()" novalidate>
            <div class="grid-2">
              <label>
                <span class="field-label">{{ themeService.t('First name', 'पहला नाम') }} *</span>
                <input [(ngModel)]="editForm.firstName" name="efn" required />
              </label>
              <label>
                <span class="field-label">{{ themeService.t('Last name', 'उपनाम') }} *</span>
                <input [(ngModel)]="editForm.lastName" name="eln" required />
              </label>
              <label>
                <span class="field-label">{{ themeService.t('Email', 'ईमेल') }} *</span>
                <input
                  type="email"
                  [(ngModel)]="editForm.email"
                  name="eem"
                  required
                  [class.input-invalid]="editForm.email.trim().length > 0 && !isValidEmail(editForm.email)" />
                <span class="field-hint error" *ngIf="editForm.email.trim().length > 0 && !isValidEmail(editForm.email)">
                  {{ themeService.t('Must include @ and a valid domain (e.g. name@domain.com)', 'मान्य ईमेल दर्ज करें (जैसे name@domain.com)') }}
                </span>
              </label>
              <label>
                <span class="field-label">{{ themeService.t('Phone (10 digits)', 'फ़ोन (10 अंक)') }} *</span>
                <input
                  type="tel"
                  inputmode="numeric"
                  maxlength="10"
                  minlength="10"
                  pattern="[0-9]{10}"
                  [ngModel]="editForm.phone"
                  (input)="onEditPhoneInput($event)"
                  name="eph"
                  required
                  placeholder="10-digit mobile number"
                  [class.input-invalid]="editForm.phone.length > 0 && editForm.phone.length !== 10" />
                <span class="field-hint error" *ngIf="editForm.phone.length > 0 && editForm.phone.length !== 10">
                  {{ themeService.t('Phone number must be 10 digits', 'फ़ोन नंबर 10 अंकों का होना चाहिए') }}
                </span>
              </label>
              <label>
                <span class="field-label">{{ themeService.t('Membership expiry', 'सदस्यता समाप्ति') }}</span>
                <input type="date" [(ngModel)]="editForm.expiresOnDate" name="eexp" />
              </label>
              <div class="form-field" *ngIf="auth.hasPermission('tenant.manage')">
                <span class="field-label">{{ themeService.t('Role', 'भूमिका') }}</span>
                <app-pill-select
                  [options]="roleSelectOptions"
                  [value]="editForm.role"
                  (valueChange)="editForm.role = $event"
                  [placeholder]="themeService.t('Select role...', 'भूमिका चुनें...')"
                  searchPlaceholder="Search role..."
                  [fullWidth]="true"
                  [fieldStyle]="true"
                  [searchable]="true"
                  ariaLabel="Edit user role" />
              </div>
              <label class="full-span" *ngIf="auth.hasPermission('tenant.manage')">
                <span class="field-label">{{ themeService.t('New password (optional)', 'नया पासवर्ड (वैकल्पिक)') }}</span>
                <input type="password" [(ngModel)]="editForm.password" name="epw" placeholder="Leave blank to keep current password" />
              </label>
            </div>
            <div class="edit-modal-actions">
              <button type="button" class="mini-btn" (click)="closeEditMember()">{{ themeService.t('Cancel', 'रद्द करें') }}</button>
              <button type="submit" class="save-btn" [appLoading]="savingEdit()" [disabled]="savingEdit() || !canSubmitEditMember()">
                {{ savingEdit() ? themeService.t('Saving...', 'सहेजा जा रहा है...') : themeService.t('Save changes', 'परिवर्तन सहेजें') }}
              </button>
            </div>
          </form>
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
    .save-btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .card { background: #FFFFFF; border: 1px solid #ECEAE4; border-radius: 14px; padding: 20px 22px; margin-bottom: 18px; }
    .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 12px 0 16px; }
    label, .form-field { display: flex; flex-direction: column; gap: 5px; font-size: 12.5px; font-weight: 600; color: var(--text-primary, #3A3934); min-width: 0; }
    .field-label { padding-left: 4px; }
    .field-hint.error { font-size: 11.5px; font-weight: 500; color: #DC2626; padding-left: 4px; }
    :host-context([data-theme="dark"]) .field-hint.error { color: #FCA5A5; }
    input.input-invalid { border-color: #DC2626 !important; }
    input { border: 1px solid #E2DFD7; border-radius: 9px; padding: 8px 10px; font-size: 13.5px; outline: none; }
    .toolbar { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 14px; }
    .role-filter-pills { display: flex; gap: 4px; background: var(--bg-surface, #FAF9F6); border: 1px solid var(--border-color, #E2DFD7); border-radius: 999px; padding: 3px; }
    .filter-pill { border: none; background: transparent; color: var(--text-muted, #6E6C64); padding: 5px 12px; border-radius: 999px; font-size: 12px; font-weight: 600; cursor: pointer; transition: background 0.15s ease, color 0.15s ease; }
    .filter-pill.active { background: #122B22; color: #D9F2B4; }
    .full-span { grid-column: 1 / -1; }
    .search-box { display: flex; align-items: center; gap: 6px; border: 1px solid #E6E3DC; border-radius: 9px; padding: 6px 10px; width: 260px; }
    .search-box input { border: none; padding: 0; width: 100%; }
    .total, .muted { color: #78766E; font-size: 13px; }
    .mono { font-family: ui-monospace, monospace; font-size: 12.5px; font-weight: 600; }
    .members-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    .members-table th { text-align: left; font-size: 12px; color: #78766E; padding: 10px 8px; border-bottom: 1px solid #ECEAE4; }
    .members-table td { padding: 12px 8px; border-bottom: 1px solid #F3F1EC; }
    .due-note { font-size: 11.5px; color: var(--text-muted, #78766E); margin-top: 3px; }
    .clickable-row { cursor: pointer; transition: background-color 0.15s ease; }
    .clickable-row:hover { background: var(--bg-hover, #F8F6F1); }
    .actions { text-align: right; white-space: nowrap; }
    .actions-wrap { display: inline-flex; gap: 8px; align-items: center; justify-content: flex-end; flex-wrap: wrap; }
    .actions-head { text-align: right !important; }
    .mini-btn { border: 1px solid #E2DFD7; background: #FAF9F6; border-radius: 8px; padding: 5px 10px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .mini-btn.warn { color: #B42318; border-color: #F2C6BC; background: #FFF6F4; }
    .status-pill { padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; white-space: nowrap; display: inline-flex; align-items: center; gap: 4px; }
    .status-pill.active { background: #E8F5EC; color: #1E6F43; }
    .status-pill.suspended { background: #FDF1E6; color: #B45309; }
    .status-pill.deactivated, .status-pill.expired { background: #FCECE8; color: #C24124; }
    .role-pill { padding: 3px 10px; border-radius: 999px; font-size: 11.5px; font-weight: 600; background: var(--bg-surface, #F3F1EC); color: var(--text-muted, #6E6C64); border: 1px solid var(--border-color, #E2DFD7); white-space: nowrap; display: inline-flex; align-items: center; }
    .role-pill.tenantadmin { background: rgba(197, 155, 87, 0.18); color: #A67C3E; border-color: rgba(197, 155, 87, 0.36); }
    .role-pill.librarian { background: rgba(59, 130, 246, 0.14); color: #2563EB; border-color: rgba(59, 130, 246, 0.3); }
    :host-context([data-theme="dark"]) .role-pill.tenantadmin { color: #E5C484; }
    :host-context([data-theme="dark"]) .role-pill.librarian { color: #93C5FD; }
    .pager { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding-top: 14px; margin-top: 10px; border-top: 1px solid var(--border-color, #ECEAE4); }
    .pager-btns { display: flex; gap: 8px; }
    .page-btn { border: 1px solid var(--border-color, #E2DFD7); background: var(--bg-surface, #FAF9F6); color: var(--text-primary, #161614); border-radius: 8px; padding: 6px 12px; font-size: 12.5px; font-weight: 600; cursor: pointer; }
    .page-btn:disabled { opacity: 0.45; cursor: not-allowed; }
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
    .modal-card.edit-member-modal { max-width: 560px; width: 100%; }
    .modal-card.delete-modal { max-width: 440px; width: 100%; }
    .edit-modal-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 8px; }
    .delete-points { margin: 0 0 20px; padding-left: 18px; color: var(--text-muted, #6E6C64); font-size: 13.5px; line-height: 1.65; }
    .delete-points li + li { margin-top: 6px; }
    .delete-actions { display: flex; justify-content: stretch; margin-top: 4px; }
    .delete-hold-btn { width: 100%; display: block; }
    :host ::ng-deep .delete-hold-btn .hold-btn { width: 100%; padding: 12px 18px; font-size: 14px; font-weight: 700; justify-content: center; }
    .modal-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 16px; }
    .modal-header h2 { margin: 2px 0 4px; font-size: 20px; }
    .self-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 4px; }
    .self-head h3 { margin: 0; }
    .self-head-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .self-edit-box { margin-top: 14px; padding: 14px 16px; border-radius: 12px; border: 1px solid var(--border-color, #ECEAE4); background: var(--bg-surface, #FAF9F6); }
    .self-footer { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-top: 12px; flex-wrap: wrap; }
    .close-btn { border: 1px solid var(--border-color, #E2DFD7); background: var(--bg-surface, #FAF9F6); color: var(--text-primary, #161614); border-radius: 8px; width: 32px; height: 32px; cursor: pointer; font-weight: 700; flex-shrink: 0; }
    @media (max-width: 720px) {
      .search-box { width: 100%; flex: 1; box-sizing: border-box; }
      .actions { flex-wrap: wrap; justify-content: flex-start; }
    }
  `]
})
export class MembersComponent implements OnInit {
  readonly loading = signal(true);
  readonly selfServiceOnly = signal(false);
  readonly showCreate = signal(false);
  readonly members = signal<MemberItem[]>([]);
  readonly totalCount = signal(0);
  readonly page = signal(1);
  readonly pageSize = 20;
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / this.pageSize)));
  readonly ownProfile = signal<MemberItem | null>(null);
  readonly error = signal<string | null>(null);
  readonly info = signal<string | null>(null);

  readonly roleSelectOptions: PillSelectOption[] = [
    { value: 'Member', label: 'Member' },
    { value: 'Librarian', label: 'Librarian' },
    { value: 'TenantAdmin', label: 'Tenant Admin' }
  ];

  search = '';
  readonly roleFilter = signal<string>('');
  newMember = { firstName: '', lastName: '', email: '', phone: '', role: '', password: '' };
  ownEdit = { firstName: '', lastName: '', email: '', phone: '' };

  constructor(private http: HttpClient, public auth: AuthService, public themeService: ThemeService) {}

  ngOnInit(): void {
    this.loadMembers(1);
  }

  formatRole(role?: string): string {
    if (role === 'TenantAdmin') return 'Tenant Admin';
    if (role === 'Librarian') return 'Librarian';
    return 'Member';
  }

  canDeleteMember(m: MemberItem): boolean {
    if (this.auth.hasPermission('tenant.manage')) return true;
    return !m.role || m.role === 'Member';
  }

  setRoleFilter(role: string): void {
    this.roleFilter.set(role);
    this.loadMembers(1);
  }

  loadMembers(page: number): void {
    const safePage = Math.max(1, page);
    this.page.set(safePage);
    this.loading.set(true);
    this.error.set(null);
    const roleParam = this.roleFilter() ? `&role=${encodeURIComponent(this.roleFilter())}` : '';
    this.http
      .get<PagedMembers>(`/api/members?search=${encodeURIComponent(this.search)}&page=${safePage}&pageSize=${this.pageSize}${roleParam}`)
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

  isValidEmail(email: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  }

  onPhoneInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digitsOnly = input.value.replace(/\D/g, '').slice(0, 10);
    input.value = digitsOnly;
    this.newMember.phone = digitsOnly;
  }

  canSubmitNewMember(): boolean {
    return (
      this.newMember.firstName.trim().length > 0 &&
      this.newMember.lastName.trim().length > 0 &&
      this.isValidEmail(this.newMember.email) &&
      /^\d{10}$/.test(this.newMember.phone)
    );
  }

  createMember(): void {
    this.error.set(null);
    if (!this.newMember.firstName.trim() || !this.newMember.lastName.trim()) {
      this.error.set('First name and last name are required.');
      return;
    }
    if (!this.isValidEmail(this.newMember.email)) {
      this.error.set('Please enter a valid email address (e.g. name@domain.com).');
      return;
    }
    if (!/^\d{10}$/.test(this.newMember.phone)) {
      this.error.set('Phone number must contain only digits and be exactly 10 digits.');
      return;
    }
    const chosenRole = this.auth.hasPermission('tenant.manage') && this.newMember.role
      ? this.newMember.role
      : 'Member';
    const usedDefaultPassword = !this.newMember.password.trim();
    const payload = {
      firstName: this.newMember.firstName,
      lastName: this.newMember.lastName,
      email: this.newMember.email,
      phone: this.newMember.phone,
      role: chosenRole,
      password: this.newMember.password.trim() || undefined
    };

    this.creatingMember.set(true);
    this.http.post<MemberItem>('/api/members', payload).subscribe({
      next: (created) => {
        this.creatingMember.set(false);
        const label = this.formatRole(created.role || chosenRole);
        this.info.set(
          usedDefaultPassword
            ? `${label} account created (initial password: Password123).`
            : `${label} account created.`
        );
        this.newMember = { firstName: '', lastName: '', email: '', phone: '', role: '', password: '' };
        this.showCreate.set(false);
        this.loadMembers(1);
      },
      error: (err) => {
        this.creatingMember.set(false);
        this.error.set(err?.error?.error || 'Could not create account.');
      }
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

  readonly editingMember = signal<MemberItem | null>(null);
  readonly creatingMember = signal(false);
  readonly savingEdit = signal(false);
  readonly editError = signal<string | null>(null);
  editForm = { firstName: '', lastName: '', email: '', phone: '', role: 'Member', expiresOnDate: '', password: '' };

  canEditMember(m: MemberItem): boolean {
    if (this.auth.hasPermission('tenant.manage')) return true;
    return !m.role || m.role === 'Member';
  }

  onMemberRowClick(m: MemberItem): void {
    if (this.canEditMember(m)) {
      this.openEditMember(m);
    }
  }

  openEditMember(m: MemberItem): void {
    const digitsPhone = (m.phone || '').replace(/\D/g, '').slice(0, 10);
    const expDate = m.expiresOnUtc ? m.expiresOnUtc.slice(0, 10) : '';
    this.editForm = {
      firstName: m.firstName,
      lastName: m.lastName,
      email: m.email,
      phone: digitsPhone,
      role: m.role || 'Member',
      expiresOnDate: expDate,
      password: ''
    };
    this.editError.set(null);
    this.editingMember.set(m);
  }

  closeEditMember(): void {
    this.editingMember.set(null);
    this.editError.set(null);
  }

  onEditPhoneInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digitsOnly = input.value.replace(/\D/g, '').slice(0, 10);
    input.value = digitsOnly;
    this.editForm.phone = digitsOnly;
  }

  canSubmitEditMember(): boolean {
    return (
      this.editForm.firstName.trim().length > 0 &&
      this.editForm.lastName.trim().length > 0 &&
      this.isValidEmail(this.editForm.email) &&
      /^\d{10}$/.test(this.editForm.phone)
    );
  }

  saveEditMember(): void {
    const em = this.editingMember();
    if (!em || !this.canSubmitEditMember()) return;
    this.savingEdit.set(true);
    this.editError.set(null);
    const payload: Record<string, unknown> = {
      firstName: this.editForm.firstName.trim(),
      lastName: this.editForm.lastName.trim(),
      email: this.editForm.email.trim(),
      phone: this.editForm.phone
    };
    if (this.auth.hasPermission('tenant.manage') && this.editForm.role) {
      payload['role'] = this.editForm.role;
    }
    if (this.auth.hasPermission('tenant.manage') && this.editForm.password.trim()) {
      payload['password'] = this.editForm.password.trim();
    }
    if (this.editForm.expiresOnDate) {
      payload['expiresOnUtc'] = new Date(this.editForm.expiresOnDate + 'T23:59:59Z').toISOString();
    }
    this.http.put<MemberItem>(`/api/members/${em.id}`, payload).subscribe({
      next: (updated) => {
        this.savingEdit.set(false);
        this.editingMember.set(null);
        this.members.update((list) => list.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)));
        this.info.set(this.themeService.t('Member details updated.', 'सदस्य विवरण अपडेट किया गया।'));
      },
      error: (err) => {
        this.savingEdit.set(false);
        const validationErrors = err?.error?.errors ? Object.values(err.error.errors).flat().join(' ') : null;
        this.editError.set(err?.error?.error || validationErrors || 'Could not update member details.');
      }
    });
  }

  confirmDelete(member: MemberItem, isSelf: boolean): void {
    this.deleteTarget.set({ member, isSelf });
  }

  executeDelete(): void {
    const target = this.deleteTarget();
    if (!target) return;
    this.error.set(null);
    this.info.set(null);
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
        if (err?.status === 404 && !target.isSelf) {
          this.members.update((list) => list.filter((m) => m.id !== target.member.id));
          this.info.set('Member profile was already deleted and has been removed from the list.');
          this.loadMembers(1);
          return;
        }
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

  dueNote(dueIso: string): string {
    const days = Math.ceil((new Date(dueIso).getTime() - Date.now()) / 86400000);
    if (days < 0) return `Overdue by ${-days} day${-days === 1 ? '' : 's'} — please return it soon`;
    if (days === 0) return 'Due today';
    return `Due in ${days} day${days === 1 ? '' : 's'}`;
  }

  requestRenewal(loanId: string): void {
    this.error.set(null);
    this.info.set(null);
    this.http.post(`/api/me/borrows/${loanId}/renew-request`, {}).subscribe({
      next: () => this.info.set('Renewal request sent to librarian.'),
      error: (err) => this.error.set(err?.error?.detail || 'Could not request renewal.')
    });
  }

  readonly editingOwnProfile = signal(false);
  readonly savingOwnProfile = signal(false);
  readonly changingOwnPassword = signal(false);
  readonly savingOwnPassword = signal(false);
  ownPasswordForm = { currentPassword: '', newPassword: '', confirmPassword: '' };

  startEditOwnProfile(): void {
    const p = this.ownProfile();
    if (!p) return;
    this.error.set(null);
    this.info.set(null);
    this.ownEdit = {
      firstName: p.firstName,
      lastName: p.lastName,
      email: p.email,
      phone: (p.phone || '').replace(/\D/g, '').slice(0, 10)
    };
    this.editingOwnProfile.set(true);
  }

  cancelEditOwnProfile(): void {
    this.editingOwnProfile.set(false);
    this.error.set(null);
  }

  onOwnPhoneInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digitsOnly = input.value.replace(/\D/g, '').slice(0, 10);
    input.value = digitsOnly;
    this.ownEdit.phone = digitsOnly;
  }

  canSubmitOwnProfile(): boolean {
    return (
      this.ownEdit.firstName.trim().length > 0 &&
      this.ownEdit.lastName.trim().length > 0 &&
      this.isValidEmail(this.ownEdit.email) &&
      /^\d{10}$/.test(this.ownEdit.phone)
    );
  }

  saveOwnProfile(): void {
    if (!this.canSubmitOwnProfile()) return;
    this.error.set(null);
    this.info.set(null);
    this.savingOwnProfile.set(true);
    const payload = {
      firstName: this.ownEdit.firstName.trim(),
      lastName: this.ownEdit.lastName.trim(),
      email: this.ownEdit.email.trim(),
      phone: this.ownEdit.phone
    };
    this.http.put<MemberItem>('/api/me/member-profile', payload).subscribe({
      next: (p) => {
        this.savingOwnProfile.set(false);
        this.editingOwnProfile.set(false);
        this.ownProfile.set(p);
        this.info.set(this.themeService.t('Your profile details have been updated.', 'आपकी प्रोफ़ाइल अपडेट कर दी गई है।'));
      },
      error: (err) => {
        this.savingOwnProfile.set(false);
        const validationErrors = err?.error?.errors ? Object.values(err.error.errors).flat().join(' ') : null;
        this.error.set(err?.error?.error || validationErrors || 'Could not update profile.');
      }
    });
  }

  startChangeOwnPassword(): void {
    this.error.set(null);
    this.info.set(null);
    this.ownPasswordForm = { currentPassword: '', newPassword: '', confirmPassword: '' };
    this.changingOwnPassword.set(true);
  }

  cancelChangeOwnPassword(): void {
    this.changingOwnPassword.set(false);
    this.error.set(null);
  }

  saveOwnPassword(): void {
    if (
      !this.ownPasswordForm.currentPassword ||
      this.ownPasswordForm.newPassword.length < 8 ||
      this.ownPasswordForm.newPassword !== this.ownPasswordForm.confirmPassword
    ) {
      return;
    }
    this.error.set(null);
    this.info.set(null);
    this.savingOwnPassword.set(true);
    this.auth.changePassword({
      currentPassword: this.ownPasswordForm.currentPassword,
      newPassword: this.ownPasswordForm.newPassword
    }).subscribe({
      next: () => {
        this.savingOwnPassword.set(false);
        this.changingOwnPassword.set(false);
        this.ownPasswordForm = { currentPassword: '', newPassword: '', confirmPassword: '' };
        this.info.set(this.themeService.t('Your password has been updated.', 'आपका पासवर्ड अपडेट कर दिया गया है।'));
      },
      error: (err) => {
        this.savingOwnPassword.set(false);
        const validationErrors = err?.error?.errors ? Object.values(err.error.errors).flat().join(' ') : null;
        this.error.set(err?.error?.error || validationErrors || 'Could not update password.');
      }
    });
  }
}
