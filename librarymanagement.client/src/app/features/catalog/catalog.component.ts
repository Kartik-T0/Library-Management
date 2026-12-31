import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { MagneticDirective } from '../../shared/ui/magnetic.directive';
import { VelocityTiltDirective } from '../../shared/ui/velocity-tilt.directive';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { PillSelectComponent, PillSelectOption } from '../../shared/ui/pill-select.component';
import { HoldButtonComponent } from '../../shared/ui/hold-button.component';
import { SkeletonComponent } from '../../shared/ui/skeleton.component';
import { LoadingButtonDirective } from '../../shared/ui/loading-button.directive';
import { PaginationComponent, getSavedPageSize } from '../../shared/ui/pagination.component';

interface BookItem {
  id: string;
  title: string;
  author: string;
  isbn: string;
  publisher: string;
  publicationYear: number;
  category: string;
  description: string;
  hasCover: boolean;
}

interface BookDetail extends BookItem {
  totalCopies: number;
  availableCopies: number;
}

interface CopyItem {
  id: string;
  barcode: string;
  status: string;
  location: string;
}

interface PagedBooks {
  items: BookItem[];
  totalCount: number;
}

@Component({
  selector: 'app-catalog',
  standalone: true,
  imports: [CommonModule, FormsModule, MagneticDirective, VelocityTiltDirective, PillSelectComponent, HoldButtonComponent, SkeletonComponent, LoadingButtonDirective, PaginationComponent],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <div class="eyebrow"><span class="dot"></span> {{ themeService.t('Catalog', 'सूची') }}</div>
          <h1>{{ themeService.t('Book catalogue', 'पुस्तक सूची') }}</h1>
          <p class="subtitle">{{ themeService.t('Click any book to view its description, copies, and availability.', 'विवरण, प्रतियाँ और उपलब्धता देखने के लिए किसी भी पुस्तक पर क्लिक करें।') }}</p>
        </div>
        <button *ngIf="authService.hasPermission('books.manage')" type="button" appMagnetic class="add-btn" (click)="showAdd.set(!showAdd())">
          {{ showAdd() ? themeService.t('Close', 'बंद करें') : themeService.t('+ Add book', '+ पुस्तक जोड़ें') }}
        </button>
      </div>

      <div class="alert error" *ngIf="error()">
        <span>{{ error() }}</span>
        <button type="button" class="mini-btn" style="margin-left:10px;" (click)="loadBooks(page())">{{ themeService.t('Retry', 'पुनः प्रयास करें') }}</button>
      </div>
      <div class="alert success" *ngIf="info()">{{ info() }}</div>

      <form *ngIf="showAdd()" (ngSubmit)="createBook()" class="card form-card">
        <h3>{{ themeService.t('Add book to catalogue', 'सूची में पुस्तक जोड़ें') }}</h3>
        <div class="isbn-lookup-row">
          <label class="isbn-field">
            <span>{{ themeService.t('ISBN (optional — 10 or 13 digits)', 'ISBN (वैकल्पिक — 10 या 13 अंक)') }}</span>
            <input [(ngModel)]="newBook.isbn" (ngModelChange)="onIsbnChange($event)" name="isbn" placeholder="978-0-13-468599-1" />
          </label>
          <button type="button" class="lookup-btn" [disabled]="lookingUp()" (click)="lookupIsbn()">
            {{ lookingUp() ? themeService.t('Looking up...', 'खोज रहे हैं...') : themeService.t('Fetch by ISBN', 'ISBN से खोजें') }}
          </button>
        </div>
        <div class="grid-2">
          <label><span>{{ themeService.t('Title', 'शीर्षक') }}</span><input [(ngModel)]="newBook.title" name="title" required /></label>
          <label><span>{{ themeService.t('Author', 'लेखक') }}</span><input [(ngModel)]="newBook.author" name="author" required /></label>
          <div class="form-field"><span class="field-label">{{ themeService.t('Category', 'श्रेणी') }}</span>
            <app-pill-select
              [options]="categoryOptions"
              [value]="newBook.category"
              (valueChange)="newBook.category = $event"
              [placeholder]="themeService.t('Select category...', 'श्रेणी चुनें...')"
              [fullWidth]="true"
              [fieldStyle]="true"
              [searchable]="true"
              [searchPlaceholder]="themeService.t('Search category...', 'श्रेणी खोजें...')"
              ariaLabel="Book category" />
          </div>
          <label><span>{{ themeService.t('Publisher', 'प्रकाशक') }}</span><input [(ngModel)]="newBook.publisher" name="pub" /></label>
          <label><span>{{ themeService.t('Year', 'वर्ष') }}</span><input type="number" [(ngModel)]="newBook.publicationYear" name="yr" /></label>
          <label>
            <span>{{ themeService.t('Number of copies', 'प्रतियों की संख्या') }}</span>
            <input type="number" min="0" max="100" [(ngModel)]="newBook.initialCopies" name="copies" />
          </label>
          <label>
            <span>{{ themeService.t('Shelf / location (optional)', 'शेल्फ़ / स्थान (वैकल्पिक)') }}</span>
            <input [(ngModel)]="newBook.copyLocation" name="copyLoc" placeholder="Main Stacks" />
          </label>
          <label class="full-span">
            <span>{{ themeService.t('Description', 'विवरण') }}</span>
            <textarea [(ngModel)]="newBook.description" rows="2" name="desc"></textarea>
          </label>
        </div>
        <button type="submit" class="save-btn" [appLoading]="savingNewBook()">{{ themeService.t('Save book', 'पुस्तक सहेजें') }}</button>
      </form>

      <div class="toolbar">
        <div class="search-box">
          <input [(ngModel)]="search" (ngModelChange)="loadBooks(1)" [placeholder]="themeService.t('Search title, author, or ISBN...', 'शीर्षक, लेखक या ISBN खोजें...')" />
        </div>
        <app-pill-select
          [options]="categoryOptions"
          [value]="categoryFilter"
          (valueChange)="categoryFilter = $event; loadBooks(1)"
          [placeholder]="themeService.t('All categories', 'सभी श्रेणियाँ')"
          [searchPlaceholder]="themeService.t('Search category...', 'श्रेणी खोजें...')"
          [clearable]="true"
          ariaLabel="Filter by category" />
        <span class="total">{{ totalCount() }} {{ themeService.t('books', 'पुस्तकें') }}</span>
      </div>

      <div class="books-grid" *ngIf="!loading(); else skel">
        <div
          class="book-card"
          *ngFor="let b of books()"
          appVelocityTilt
          [maxTilt]="3"
          (click)="openBookDetail(b)">
          <div class="cover-box" [class.fallback]="showCoverFallback(b)">
            <img
              *ngIf="!showCoverFallback(b)"
              [src]="coverSrc(b)"
              [alt]="b.title"
              loading="lazy"
              decoding="async"
              (error)="onImgError(b.id)" />
            <div class="cover-fallback" *ngIf="showCoverFallback(b)">
              <span class="fb-title">{{ b.title }}</span>
              <span class="fb-author">{{ b.author }}</span>
            </div>
          </div>
          <div class="book-body">
            <span class="cat-pill">{{ b.category }}</span>
            <h4>{{ b.title }}</h4>
            <p class="author">{{ b.author }} · {{ b.publicationYear }}</p>
            <p class="isbn">ISBN {{ b.isbn }}</p>
          </div>
        </div>
      </div>

      <app-pagination
        *ngIf="!loading() && totalCount() > 0"
        [page]="page()"
        [pageSize]="pageSize()"
        [totalCount]="totalCount()"
        (pageChange)="loadBooks($event)"
        (pageSizeChange)="onPageSizeChange($event)" />

      <ng-template #skel>
        <app-skeleton shape="cards" [count]="6"></app-skeleton>
      </ng-template>

      <!-- Book details modal -->
      <div class="modal-backdrop" *ngIf="selectedBook()" (click)="closeDetail()">
        <div class="modal-card" (click)="$event.stopPropagation()">
          <div class="modal-top">
            <div class="modal-cover-wrap">
              <div class="modal-cover" [class.fallback]="showCoverFallback(selectedBook()!)">
                <img
                  *ngIf="!showCoverFallback(selectedBook()!)"
                  [src]="coverSrc(selectedBook()!)"
                  [alt]="selectedBook()!.title"
                  (error)="onImgError(selectedBook()!.id)" />
                <div class="cover-fallback modal-fb" *ngIf="showCoverFallback(selectedBook()!)">
                  <span class="fb-title">{{ selectedBook()!.title }}</span>
                  <span class="fb-author">{{ selectedBook()!.author }}</span>
                </div>
              </div>
              <label *ngIf="authService.hasPermission('books.manage')" class="upload-cover-btn">
                <input type="file" accept="image/*" (change)="onCoverSelected($event, selectedBook()!.id)" hidden />
                {{ uploadingCover() ? themeService.t('Uploading...', 'अपलोड हो रहा है...') : themeService.t('Upload cover', 'कवर अपलोड करें') }}
              </label>
            </div>
            <div class="modal-meta" *ngIf="!editingBook(); else editBookTpl">
              <span class="cat-pill">{{ selectedBook()!.category }}</span>
              <h2>{{ selectedBook()!.title }}</h2>
              <p class="author">{{ selectedBook()!.author }} · {{ selectedBook()!.publisher }} ({{ selectedBook()!.publicationYear }})</p>
              <p class="isbn">ISBN: {{ selectedBook()!.isbn }}</p>
              <p class="desc">{{ selectedBook()!.description || 'No description available.' }}</p>
              <div class="meta-actions">
                <div class="avail-badge">
                  {{ selectedBook()!.availableCopies }} of {{ selectedBook()!.totalCopies }} copies available
                </div>
                <button
                  *ngIf="authService.hasPermission('books.manage')"
                  type="button"
                  class="mini-btn"
                  (click)="startEditBook()">
                  {{ themeService.t('Edit details', 'विवरण संपादित करें') }}
                </button>
              </div>
            </div>
            <ng-template #editBookTpl>
              <form class="modal-meta" (ngSubmit)="saveBookEdit()">
                <div class="alert error" *ngIf="modalError()">{{ modalError() }}</div>
                <div class="grid-2 compact-grid">
                  <label class="full-span">
                    <span>{{ themeService.t('Title', 'शीर्षक') }} *</span>
                    <input [(ngModel)]="editBookForm.title" name="editTitle" required />
                  </label>
                  <label>
                    <span>{{ themeService.t('Author', 'लेखक') }} *</span>
                    <input [(ngModel)]="editBookForm.author" name="editAuthor" required />
                  </label>
                  <div class="form-field">
                    <span class="field-label">{{ themeService.t('Category', 'श्रेणी') }}</span>
                    <app-pill-select
                      [options]="categoryOptions"
                      [value]="editBookForm.category"
                      (valueChange)="editBookForm.category = $event"
                      [placeholder]="themeService.t('Select category...', 'श्रेणी चुनें...')"
                      [fullWidth]="true"
                      [fieldStyle]="true"
                      [searchable]="true"
                      [searchPlaceholder]="themeService.t('Search category...', 'श्रेणी खोजें...')"
                      ariaLabel="Edit book category" />
                  </div>
                  <label>
                    <span>{{ themeService.t('ISBN (10 or 13 digits)', 'ISBN') }}</span>
                    <input [(ngModel)]="editBookForm.isbn" name="editIsbn" />
                  </label>
                  <label>
                    <span>{{ themeService.t('Publisher', 'प्रकाशक') }}</span>
                    <input [(ngModel)]="editBookForm.publisher" name="editPub" />
                  </label>
                  <label>
                    <span>{{ themeService.t('Year', 'वर्ष') }}</span>
                    <input type="number" [(ngModel)]="editBookForm.publicationYear" name="editYr" />
                  </label>
                  <label class="full-span">
                    <span>{{ themeService.t('Description', 'विवरण') }}</span>
                    <textarea [(ngModel)]="editBookForm.description" name="editDesc" rows="3"></textarea>
                  </label>
                </div>
                <div class="edit-actions">
                  <button type="button" class="mini-btn" (click)="cancelEditBook()">{{ themeService.t('Cancel', 'रद्द करें') }}</button>
                  <button type="submit" class="save-btn" [disabled]="savingBook() || !editBookForm.title.trim() || !editBookForm.author.trim()">
                    {{ savingBook() ? themeService.t('Saving...', 'सहेजा जा रहा है...') : themeService.t('Save changes', 'परिवर्तन सहेजें') }}
                  </button>
                </div>
              </form>
            </ng-template>
            <button type="button" class="close-x" (click)="closeDetail()">✕</button>
          </div>

          <div class="copies-section">
            <div class="copies-head">
              <h4>{{ themeService.t('Physical copies', 'भौतिक प्रतियाँ') }} ({{ selectedCopies().length }})</h4>
              <div class="add-copies-bar" *ngIf="authService.hasPermission('books.manage')">
                <input
                  type="number"
                  min="1"
                  max="100"
                  class="copies-count-input"
                  [(ngModel)]="batchCopies.count"
                  name="batchCount"
                  [title]="themeService.t('Number of copies to add', 'जोड़ने के लिए प्रतियों की संख्या')" />
                <input
                  type="text"
                  class="copies-loc-input"
                  [(ngModel)]="batchCopies.location"
                  name="batchLoc"
                  [placeholder]="themeService.t('Shelf (e.g. Main Stacks)', 'शेल्फ़ स्थान')" />
                <button
                  type="button"
                  class="mini-btn"
                  [disabled]="addingCopies() || batchCopies.count < 1"
                  (click)="addCopiesToSelected()">
                  {{ addingCopies() ? '...' : themeService.t('+ Add copies', '+ प्रतियाँ जोड़ें') }}
                </button>
              </div>
            </div>
            <div class="alert error" *ngIf="modalError() && !editingBook()">{{ modalError() }}</div>
            <table class="copies-table" *ngIf="selectedCopies().length > 0; else noCopies">
              <thead>
                <tr><th>Barcode</th><th>Location</th><th>Status</th></tr>
              </thead>
              <tbody>
                <tr *ngFor="let c of selectedCopies()">
                  <td class="mono">{{ c.barcode }}</td>
                  <td>{{ c.location }}</td>
                  <td><span class="status-pill">{{ formatCopyStatus(c.status) }}</span></td>
                </tr>
              </tbody>
            </table>
            <ng-template #noCopies>
              <p class="muted">No physical copies registered yet.</p>
            </ng-template>
          </div>

          <div class="modal-footer" *ngIf="authService.hasPermission('books.manage')">
            <app-hold-button
              [label]="themeService.t('Hold to delete book', 'पुस्तक हटाने के लिए दबाए रखें')"
              [confirmedLabel]="themeService.t('✓ Deleted', '✓ हटाया गया')"
              (confirmedAction)="deleteBook(selectedBook()!.id)" />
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
    .card { background: #FFFFFF; border: 1px solid #ECEAE4; border-radius: 14px; padding: 20px 22px; margin-bottom: 18px; text-align: left; }
    .form-card h3 { margin: 0 0 8px; text-align: left; }
    .isbn-lookup-row { display: flex; gap: 10px; align-items: flex-end; margin-top: 12px; }
    .isbn-field { flex: 1; }
    .lookup-btn {
      background: #E9F5E3; color: #122B22; border: 1px solid #C5E0B4; border-radius: 9px;
      padding: 8px 14px; font-size: 13px; font-weight: 600; cursor: pointer; height: 36px;
    }
    .lookup-btn:disabled { opacity: 0.6; cursor: not-allowed; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 12px 0 16px; }
    .full-span { grid-column: 1 / -1; }
    .compact-grid { margin: 6px 0 12px; gap: 10px; }
    label, .form-field { display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; font-weight: 600; color: var(--text-primary, #3A3934); min-width: 0; }
    input, select, textarea { border: 1px solid #E2DFD7; border-radius: 9px; padding: 8px 10px; font-size: 13.5px; outline: none; background: #FFFFFF; font-family: inherit; }
    .toolbar { display: flex; align-items: center; gap: 12px; margin-bottom: 18px; }
    .search-box { display: flex; align-items: center; gap: 6px; background: #FFFFFF; border: 1px solid #E6E3DC; border-radius: 9px; padding: 7px 12px; width: 280px; }
    .search-box input { border: none; padding: 0; width: 100%; }
    .cat-select { padding: 7px 10px; }
    .total, .muted { margin-left: auto; color: #78766E; font-size: 13px; }
    .books-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; }
    .book-card {
      background: #FFFFFF; border: 1px solid #ECEAE4; border-radius: 14px; padding: 16px;
      display: flex; gap: 14px; align-items: flex-start; cursor: pointer;
    }
    .cover-box {
      width: 64px; height: 92px; border-radius: 8px; background: var(--bg-surface, #EAE6DC);
      border: 1px solid var(--border-color, #E2DFD7);
      overflow: hidden; flex-shrink: 0; display: flex; align-items: center; justify-content: center;
    }
    .cover-box.fallback, .modal-cover.fallback {
      background: linear-gradient(145deg, #1E4D3A 0%, #122B22 100%);
      border-color: rgba(217, 179, 118, 0.38);
    }
    .cover-fallback {
      width: 100%; height: 100%; padding: 6px; box-sizing: border-box;
      display: flex; flex-direction: column; justify-content: space-between;
      border-left: 3px solid #D9B376; color: #F5E6C8; text-align: left;
    }
    .cover-fallback .fb-title {
      font-size: 9.5px; font-weight: 700; line-height: 1.2;
      display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden;
    }
    .cover-fallback .fb-author {
      font-size: 8px; color: #C7D8D0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .cover-fallback.modal-fb { padding: 10px; }
    .cover-fallback.modal-fb .fb-title { font-size: 12px; -webkit-line-clamp: 5; }
    .cover-fallback.modal-fb .fb-author { font-size: 10px; }
    .modal-cover-wrap { display: flex; flex-direction: column; align-items: center; gap: 8px; flex-shrink: 0; }
    .modal-cover { width: 100px; height: 144px; border-radius: 10px; background: var(--bg-surface, #EAE6DC); border: 1px solid var(--border-color, #E2DFD7); overflow: hidden; display: flex; align-items: center; justify-content: center; }
    .modal-cover img { width: 100%; height: 100%; object-fit: cover; }
    .upload-cover-btn {
      font-size: 11.5px; font-weight: 600; color: var(--accent-emerald, #1E543D);
      background: var(--bg-surface, #FAF9F6); border: 1px solid var(--border-color, #E2DFD7);
      border-radius: 999px; padding: 4px 10px; cursor: pointer; text-align: center;
    }
    .upload-cover-btn:hover { border-color: #C59B57; }
    .cover-box img { width: 100%; height: 100%; object-fit: cover; }
    .book-body { min-width: 0; }
    .cat-pill { display: inline-block; font-size: 11px; font-weight: 600; color: #2E6F52; background: #E9F5E3; padding: 2px 8px; border-radius: 999px; margin-bottom: 6px; }
    h4 { margin: 0 0 4px; font-size: 15px; color: #161614; }
    .author { margin: 0 0 4px; font-size: 12.5px; color: #6E6C64; }
    .isbn { margin: 0; font-size: 11.5px; color: #8A877E; font-family: ui-monospace, monospace; }
    .alert { padding: 9px 12px; border-radius: 9px; font-size: 13px; margin-bottom: 14px; }
    .alert.error { background: #FCECE8; color: #B42318; }
    .alert.success { background: #E8F5EC; color: #1E6F43; }
    .sk-card { height: 112px; border-radius: 14px; background: #F1EFEA; }

    .modal-backdrop {
      position: fixed; inset: 0; background: rgba(0, 0, 0, 0.45);
      display: flex; align-items: center; justify-content: center; padding: 24px; z-index: 50;
    }
    .modal-card {
      background: var(--bg-card, #FFFFFF); border-radius: 16px; padding: 24px 28px;
      max-width: 640px; width: 100%; max-height: 85vh; overflow-y: auto;
      box-shadow: 0 24px 48px rgba(0,0,0,0.22);
    }
    .modal-top { display: flex; gap: 20px; align-items: flex-start; position: relative; }
    .modal-meta { flex: 1; }
    .modal-meta h2 { margin: 4px 0 6px; font-size: 20px; }
    .desc { font-size: 13.5px; color: var(--text-muted, #5C5A52); line-height: 1.5; margin: 10px 0; }
    .avail-badge { display: inline-block; background: #E8F5EC; color: #1E6F43; font-size: 12px; font-weight: 600; padding: 4px 10px; border-radius: 999px; }
    .meta-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 6px; }
    .edit-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px; }
    .mini-btn { border: 1px solid var(--border-color, #E2DFD7); background: var(--bg-surface, #FAF9F6); color: var(--text-primary, #161614); border-radius: 8px; padding: 5px 12px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .mini-btn:disabled, .save-btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .close-x { border: none; background: transparent; font-size: 18px; cursor: pointer; color: #78766E; }
    .copies-section { margin-top: 20px; border-top: 1px solid var(--border-color, #ECEAE4); padding-top: 14px; }
    .copies-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }
    .copies-head h4 { margin: 0; }
    .add-copies-bar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .copies-count-input { width: 64px; padding: 5px 8px; font-size: 12.5px; }
    .copies-loc-input { width: 150px; padding: 5px 8px; font-size: 12.5px; }
    .copies-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .copies-table th { text-align: left; color: #78766E; padding: 6px; border-bottom: 1px solid #ECEAE4; }
    .copies-table td { padding: 8px 6px; border-bottom: 1px solid #F3F1EC; }
    .modal-footer { margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--border-color, #ECEAE4); display: flex; justify-content: flex-end; }
    .mono { font-family: ui-monospace, monospace; }
    .status-pill { background: #E9F0FC; color: #2B59B5; padding: 2px 8px; border-radius: 999px; font-size: 11.5px; font-weight: 600; }
    .pager { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-top: 20px; padding-top: 14px; border-top: 1px solid var(--border-color, #ECEAE4); }
    .pager-info { font-size: 12.5px; color: var(--text-muted, #78766E); }
    .pager-btns { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
    .page-btn { border: 1px solid var(--border-color, #E2DFD7); background: var(--bg-surface, #FAF9F6); color: var(--text-primary, #161614); border-radius: 8px; padding: 6px 12px; font-size: 12.5px; font-weight: 600; cursor: pointer; }
    .page-btn:disabled { opacity: 0.45; cursor: not-allowed; }
  `]
})
export class CatalogComponent implements OnInit {
  readonly categories = ['Fiction', 'Non-Fiction', 'Science', 'Technology', 'History', 'Biography', 'Philosophy', 'Arts', 'Children', 'Reference'];
  readonly categoryOptions: PillSelectOption[] = this.categories.map(c => ({ value: c, label: c }));
  readonly loading = signal(true);
  readonly showAdd = signal(false);
  readonly lookingUp = signal(false);
  readonly books = signal<BookItem[]>([]);
  readonly totalCount = signal(0);
  readonly page = signal(1);
  readonly pageSize = signal(getSavedPageSize(20));
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / this.pageSize())));
  readonly pageNumbers = computed(() => Array.from({ length: this.totalPages() }, (_, i) => i + 1));
  readonly selectedBook = signal<BookDetail | null>(null);
  readonly selectedCopies = signal<CopyItem[]>([]);
  readonly error = signal<string | null>(null);
  readonly info = signal<string | null>(null);
  readonly editingBook = signal(false);
  readonly savingBook = signal(false);
  readonly savingNewBook = signal(false);
  readonly addingCopies = signal(false);
  readonly modalError = signal<string | null>(null);

  search = '';
  categoryFilter = '';
  newBook = { title: '', author: '', isbn: '', publisher: '', publicationYear: 2026, category: 'Fiction', description: '', coverUrl: '', initialCopies: 1, copyLocation: '' };
  editBookForm = { title: '', author: '', isbn: '', publisher: '', publicationYear: 2026, category: 'Fiction', description: '' };
  batchCopies = { count: 1, location: '' };
  private lastLookedUpIsbn = '';

  constructor(private http: HttpClient, public authService: AuthService, public themeService: ThemeService) {}

  ngOnInit(): void {
    this.loadBooks(1);
  }

  readonly failedCovers = signal<Set<string>>(new Set());
  readonly uploadingCover = signal(false);
  readonly coverBlobUrls = signal<Record<string, string>>({});
  private loadingCovers = new Set<string>();
  private coverVersion = 0;

  ngOnDestroy(): void {
    for (const url of Object.values(this.coverBlobUrls())) {
      URL.revokeObjectURL(url);
    }
  }

  showCoverFallback(book: BookItem): boolean {
    return this.failedCovers().has(book.id) || !this.coverSrc(book);
  }

  coverSrc(book: BookItem): string {
    if (book.hasCover) {
      const existing = this.coverBlobUrls()[book.id];
      if (existing) return existing;
      if (!this.loadingCovers.has(book.id)) {
        this.loadCoverBlob(book.id);
      }
      return '';
    }
    const cleanIsbn = (book.isbn || '').replace(/[^0-9Xx]/g, '');
    if (cleanIsbn.length !== 10 && cleanIsbn.length !== 13) {
      return '';
    }
    return `https://covers.openlibrary.org/b/isbn/${cleanIsbn}-M.jpg?default=false`;
  }

  private loadCoverBlob(bookId: string, force = false): void {
    if (this.loadingCovers.has(bookId) && !force) return;
    this.loadingCovers.add(bookId);
    this.http.get(`/api/books/${bookId}/cover?v=${this.coverVersion}`, { responseType: 'blob' }).subscribe({
      next: (blob) => {
        this.loadingCovers.delete(bookId);
        const objectUrl = URL.createObjectURL(blob);
        this.coverBlobUrls.update((map) => {
          const prev = map[bookId];
          if (prev) URL.revokeObjectURL(prev);
          return { ...map, [bookId]: objectUrl };
        });
      },
      error: () => {
        this.loadingCovers.delete(bookId);
        this.onImgError(bookId);
      }
    });
  }

  onImgError(bookId: string): void {
    this.failedCovers.update((set) => {
      const next = new Set(set);
      next.add(bookId);
      return next;
    });
  }

  deleteBook(bookId: string): void {
    this.error.set(null);
    this.http.delete(`/api/books/${bookId}`).subscribe({
      next: () => {
        this.selectedBook.set(null);
        this.books.update((list) => list.filter((b) => b.id !== bookId));
        this.totalCount.update((c) => Math.max(0, c - 1));
        this.info.set(this.themeService.t('Book deleted.', 'पुस्तक हटा दी गई।'));
      },
      error: (err) => {
        this.error.set(err?.error?.error || 'Could not delete book.');
      }
    });
  }

  onCoverSelected(event: Event, bookId: string): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.uploadingCover.set(true);
    this.modalError.set(null);
    const form = new FormData();
    form.append('file', file);
    this.http.put(`/api/books/${bookId}/cover`, form).subscribe({
      next: () => {
        this.coverVersion++;
        this.failedCovers.update((set) => {
          const next = new Set(set);
          next.delete(bookId);
          return next;
        });
        this.selectedBook.update((b) => (b && b.id === bookId ? { ...b, hasCover: true } : b));
        this.books.update((list) => list.map((b) => (b.id === bookId ? { ...b, hasCover: true } : b)));
        this.loadCoverBlob(bookId, true);
        this.uploadingCover.set(false);
        input.value = '';
      },
      error: (err) => {
        this.uploadingCover.set(false);
        this.modalError.set(err?.error?.error || 'Could not upload cover.');
        input.value = '';
      }
    });
  }

  formatCopyStatus(status: string): string {
    return status === 'OnLoan' ? 'Borrowed' : status;
  }

  openBookDetail(book: BookItem): void {
    this.editingBook.set(false);
    this.modalError.set(null);
    this.batchCopies = { count: 1, location: '' };
    this.http.get<BookDetail>(`/api/books/${book.id}`).subscribe({
      next: (detail) => this.selectedBook.set(detail),
      error: () => {}
    });
    this.http.get<CopyItem[]>(`/api/books/${book.id}/copies`).subscribe({
      next: (copies) => this.selectedCopies.set(copies),
      error: () => this.selectedCopies.set([])
    });
  }

  closeDetail(): void {
    this.selectedBook.set(null);
    this.selectedCopies.set([]);
    this.editingBook.set(false);
    this.modalError.set(null);
  }

  startEditBook(): void {
    const b = this.selectedBook();
    if (!b) return;
    this.editBookForm = {
      title: b.title,
      author: b.author,
      isbn: b.isbn.startsWith('NA-') ? '' : b.isbn,
      publisher: b.publisher,
      publicationYear: b.publicationYear,
      category: b.category || 'Fiction',
      description: b.description || ''
    };
    this.modalError.set(null);
    this.editingBook.set(true);
  }

  cancelEditBook(): void {
    this.editingBook.set(false);
    this.modalError.set(null);
  }

  saveBookEdit(): void {
    const b = this.selectedBook();
    if (!b || !this.editBookForm.title.trim() || !this.editBookForm.author.trim()) return;
    this.savingBook.set(true);
    this.modalError.set(null);
    const payload = {
      title: this.editBookForm.title.trim(),
      author: this.editBookForm.author.trim(),
      isbn: this.editBookForm.isbn.trim(),
      publisher: this.editBookForm.publisher.trim(),
      publicationYear: this.editBookForm.publicationYear || 2026,
      category: this.editBookForm.category || 'Fiction',
      description: this.editBookForm.description.trim()
    };
    this.http.put<BookItem>(`/api/books/${b.id}`, payload).subscribe({
      next: (updated) => {
        this.savingBook.set(false);
        this.editingBook.set(false);
        this.selectedBook.update((curr) => (curr ? { ...curr, ...updated } : curr));
        this.books.update((list) => list.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)));
        this.info.set(this.themeService.t('Book details updated.', 'पुस्तक विवरण अपडेट किया गया।'));
      },
      error: (err) => {
        this.savingBook.set(false);
        const validationErrors = err?.error?.errors ? Object.values(err.error.errors).flat().join(' ') : null;
        this.modalError.set(err?.error?.error || validationErrors || 'Could not update book details.');
      }
    });
  }

  addCopiesToSelected(): void {
    const b = this.selectedBook();
    const count = Math.max(1, Math.min(100, Math.floor(Number(this.batchCopies.count) || 0)));
    if (!b || count < 1) return;
    this.addingCopies.set(true);
    this.modalError.set(null);
    this.http.post<CopyItem[]>(`/api/books/${b.id}/copies/batch`, {
      count,
      location: this.batchCopies.location.trim() || undefined
    }).subscribe({
      next: (added) => {
        this.addingCopies.set(false);
        this.selectedCopies.update((curr) => [...curr, ...added]);
        this.selectedBook.update((curr) =>
          curr
            ? {
                ...curr,
                totalCopies: curr.totalCopies + added.length,
                availableCopies: curr.availableCopies + added.length
              }
            : curr
        );
        this.batchCopies = { count: 1, location: '' };
      },
      error: (err) => {
        this.addingCopies.set(false);
        this.modalError.set(err?.error?.error || 'Could not add copies.');
      }
    });
  }

  onPageSizeChange(nextSize: number): void {
    this.pageSize.set(nextSize);
    this.loadBooks(1);
  }

  loadBooks(page: number): void {
    const safePage = Math.max(1, page);
    this.page.set(safePage);
    this.loading.set(true);
    this.error.set(null);
    const url = `/api/books?search=${encodeURIComponent(this.search)}&category=${encodeURIComponent(this.categoryFilter)}&page=${safePage}&pageSize=${this.pageSize()}`;
    this.http.get<PagedBooks>(url).subscribe({
      next: (res) => {
        this.books.set(res.items);
        this.totalCount.set(res.totalCount);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.status === 401 ? 'Sign in to view the book catalogue.' : 'Could not load catalogue.');
      }
    });
  }

  onIsbnChange(value: string): void {
    const cleaned = value.replace(/[^0-9Xx]/g, '').toUpperCase();
    if ((cleaned.length === 10 || cleaned.length === 13) && cleaned !== this.lastLookedUpIsbn) {
      this.lastLookedUpIsbn = cleaned;
      this.lookupIsbn();
    }
  }

  lookupIsbn(): void {
    const raw = this.newBook.isbn.trim();
    if (!raw) return;
    this.lookingUp.set(true);
    this.error.set(null);
    this.info.set(null);

    this.http.get<{
      title: string;
      author: string;
      publisher: string;
      publicationYear: number;
      description?: string;
      coverUrl?: string | null;
      source?: string;
    }>(
      `/api/books/isbn/${encodeURIComponent(raw)}`
    ).subscribe({
      next: (res) => {
        this.lookingUp.set(false);
        this.newBook.title = res.title || this.newBook.title;
        this.newBook.author = res.author || this.newBook.author;
        this.newBook.publisher = res.publisher || this.newBook.publisher;
        this.newBook.publicationYear = res.publicationYear || this.newBook.publicationYear;
        this.newBook.description = res.description || this.newBook.description;
        this.newBook.coverUrl = res.coverUrl || '';
        this.info.set(`Book details fetched from ${res.source || 'ISBN lookup'}.`);
      },
      error: (err) => {
        this.lookingUp.set(false);
        this.error.set(err?.error?.error || 'Could not find book details for that ISBN.');
      }
    });
  }

  createBook(): void {
    this.error.set(null);
    this.info.set(null);
    this.savingNewBook.set(true);
    const initialCopies = Math.max(0, Math.min(100, Math.floor(Number(this.newBook.initialCopies) || 0)));
    const payload = {
      ...this.newBook,
      category: this.newBook.category || 'Fiction',
      initialCopies,
      copyLocation: this.newBook.copyLocation.trim() || undefined
    };
    this.http.post<BookItem>('/api/books', payload).subscribe({
      next: () => {
        this.savingNewBook.set(false);
        this.info.set('Book added to catalogue.');
        this.showAdd.set(false);
        this.newBook = { title: '', author: '', isbn: '', publisher: '', publicationYear: 2026, category: 'Fiction', description: '', coverUrl: '', initialCopies: 1, copyLocation: '' };
        this.loadBooks(1);
      },
      error: (err) => {
        this.savingNewBook.set(false);
        const validationErrors = err?.error?.errors
          ? Object.values(err.error.errors).flat().join(' ')
          : null;
        this.error.set(
          err?.error?.error ||
          validationErrors ||
          (err?.status === 403 ? 'Requires Librarian or Admin role.' : 'Could not add book.')
        );
      }
    });
  }
}
