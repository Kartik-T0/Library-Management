import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { MagneticDirective } from '../../shared/ui/magnetic.directive';
import { VelocityTiltDirective } from '../../shared/ui/velocity-tilt.directive';
import { AuthService } from '../../core/services/auth.service';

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

interface PagedBooks {
  items: BookItem[];
  totalCount: number;
  page: number;
  pageSize: number;
}

@Component({
  selector: 'app-catalog',
  standalone: true,
  imports: [CommonModule, FormsModule, MagneticDirective, VelocityTiltDirective],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <div class="eyebrow"><span class="dot"></span> Catalog</div>
          <h1>Book catalog</h1>
          <p class="subtitle">Search titles, authors, and ISBNs across your library collection.</p>
        </div>
        <button *ngIf="authService.hasPermission('books.manage')" type="button" appMagnetic class="add-btn" (click)="showAdd.set(!showAdd())">
          {{ showAdd() ? 'Close' : '+ Add book' }}
        </button>
      </div>

      <div class="alert error" *ngIf="error()">{{ error() }}</div>
      <div class="alert success" *ngIf="info()">{{ info() }}</div>

      <form *ngIf="showAdd()" (ngSubmit)="createBook()" class="card form-card">
        <h3>Add book to catalog</h3>
        <div class="isbn-lookup-row">
          <label class="isbn-field">
            <span>ISBN (10 or 13 digits)</span>
            <input [(ngModel)]="newBook.isbn" (ngModelChange)="onIsbnChange($event)" name="isbn" required placeholder="978-0-13-468599-1" />
          </label>
          <button type="button" class="lookup-btn" [disabled]="lookingUp()" (click)="lookupIsbn()">
            {{ lookingUp() ? 'Looking up...' : 'Fetch by ISBN' }}
          </button>
        </div>
        <div class="grid-2">
          <label><span>Title</span><input [(ngModel)]="newBook.title" name="title" required /></label>
          <label><span>Author</span><input [(ngModel)]="newBook.author" name="author" required /></label>
          <label><span>Category</span>
            <select [(ngModel)]="newBook.category" name="category">
              <option *ngFor="let c of categories" [value]="c">{{ c }}</option>
            </select>
          </label>
          <label><span>Publisher</span><input [(ngModel)]="newBook.publisher" name="pub" /></label>
          <label><span>Year</span><input type="number" [(ngModel)]="newBook.publicationYear" name="yr" /></label>
        </div>
        <button type="submit" class="save-btn">Save book</button>
      </form>

      <div class="toolbar">
        <div class="search-box">
          <span>🔍</span>
          <input [(ngModel)]="search" (ngModelChange)="loadBooks(1)" placeholder="Search title, author, or ISBN..." />
        </div>
        <select [(ngModel)]="categoryFilter" (ngModelChange)="loadBooks(1)" class="cat-select">
          <option value="">All categories</option>
          <option *ngFor="let c of categories" [value]="c">{{ c }}</option>
        </select>
        <span class="total">{{ totalCount() }} books</span>
      </div>

      <div class="books-grid" *ngIf="!loading(); else skel">
        <div class="book-card" *ngFor="let b of books()" appVelocityTilt [maxTilt]="3">
          <div class="cover-box">
            <img *ngIf="b.hasCover" [src]="'/api/books/' + b.id + '/cover'" [alt]="b.title" />
            <span *ngIf="!b.hasCover" class="cover-fallback">📖</span>
          </div>
          <div class="book-body">
            <span class="cat-pill">{{ b.category }}</span>
            <h4>{{ b.title }}</h4>
            <p class="author">{{ b.author }} · {{ b.publicationYear }}</p>
            <p class="isbn">ISBN {{ b.isbn }}</p>
          </div>
        </div>
      </div>

      <ng-template #skel>
        <div class="books-grid">
          <div class="sk-card" *ngFor="let s of [1,2,3]"></div>
        </div>
      </ng-template>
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
    label { display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; font-weight: 600; color: #3A3934; }
    input, select { border: 1px solid #E2DFD7; border-radius: 9px; padding: 8px 10px; font-size: 13.5px; outline: none; background: #FFFFFF; }
    .toolbar { display: flex; align-items: center; gap: 12px; margin-bottom: 18px; }
    .search-box { display: flex; align-items: center; gap: 6px; background: #FFFFFF; border: 1px solid #E6E3DC; border-radius: 9px; padding: 7px 12px; width: 280px; }
    .search-box input { border: none; padding: 0; width: 100%; }
    .cat-select { padding: 7px 10px; }
    .total { margin-left: auto; color: #78766E; font-size: 13px; }
    .books-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 16px; }
    .book-card {
      background: #FFFFFF; border: 1px solid #ECEAE4; border-radius: 14px; padding: 16px;
      display: flex; gap: 14px; align-items: flex-start;
    }
    .cover-box {
      width: 56px; height: 78px; border-radius: 8px; background: #E9F5E3;
      display: flex; align-items: center; justify-content: center; overflow: hidden; flex-shrink: 0;
    }
    .cover-box img { width: 100%; height: 100%; object-fit: cover; }
    .cover-fallback { font-size: 24px; }
    .book-body { min-width: 0; }
    .cat-pill { display: inline-block; font-size: 11px; font-weight: 600; color: #2E6F52; background: #E9F5E3; padding: 2px 8px; border-radius: 999px; margin-bottom: 6px; }
    h4 { margin: 0 0 4px; font-size: 15px; color: #161614; }
    .author { margin: 0 0 4px; font-size: 12.5px; color: #6E6C64; }
    .isbn { margin: 0; font-size: 11.5px; color: #8A877E; font-family: ui-monospace, monospace; }
    .alert { padding: 9px 12px; border-radius: 9px; font-size: 13px; margin-bottom: 14px; }
    .alert.error { background: #FCECE8; color: #B42318; }
    .alert.success { background: #E8F5EC; color: #1E6F43; }
    .sk-card { height: 112px; border-radius: 14px; background: #F1EFEA; }
  `]
})
export class CatalogComponent implements OnInit {
  readonly categories = ['Fiction', 'Non-Fiction', 'Science', 'Technology', 'History', 'Biography', 'Philosophy', 'Arts', 'Children', 'Reference'];
  readonly loading = signal(true);
  readonly showAdd = signal(false);
  readonly lookingUp = signal(false);
  readonly books = signal<BookItem[]>([]);
  readonly totalCount = signal(0);
  readonly error = signal<string | null>(null);
  readonly info = signal<string | null>(null);

  search = '';
  categoryFilter = '';
  newBook = { title: '', author: '', isbn: '', publisher: '', publicationYear: 2026, category: 'Technology' };

  constructor(private http: HttpClient, public authService: AuthService) {}

  ngOnInit(): void {
    this.loadBooks(1);
  }

  loadBooks(page: number): void {
    this.loading.set(true);
    this.error.set(null);
    const url = `/api/books?search=${encodeURIComponent(this.search)}&category=${encodeURIComponent(this.categoryFilter)}&page=${page}&pageSize=20`;
    this.http.get<PagedBooks>(url).subscribe({
      next: (res) => {
        this.books.set(res.items);
        this.totalCount.set(res.totalCount);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.status === 401 ? 'Sign in to view the book catalog.' : 'Could not load catalog.');
      }
    });
  }

  private lastLookedUpIsbn = '';

  onIsbnChange(value: string): void {
    const digits = value.replace(/\D/g, '');
    if ((digits.length === 10 || digits.length === 13) && digits !== this.lastLookedUpIsbn) {
      this.lastLookedUpIsbn = digits;
      this.lookupIsbn();
    }
  }

  lookupIsbn(): void {
    const raw = this.newBook.isbn.trim();
    if (!raw) return;
    this.lookingUp.set(true);
    this.error.set(null);
    this.info.set(null);

    this.http.get<{ title: string; author: string; publisher: string; publicationYear: number }>(
      `/api/books/isbn/${encodeURIComponent(raw)}`
    ).subscribe({
      next: (res) => {
        this.lookingUp.set(false);
        this.newBook.title = res.title || this.newBook.title;
        this.newBook.author = res.author || this.newBook.author;
        this.newBook.publisher = res.publisher || this.newBook.publisher;
        this.newBook.publicationYear = res.publicationYear || this.newBook.publicationYear;
        this.info.set('Book details fetched from Open Library.');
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
    this.http.post<BookItem>('/api/books', this.newBook).subscribe({
      next: () => {
        this.info.set('Book added to catalog.');
        this.showAdd.set(false);
        this.newBook = { title: '', author: '', isbn: '', publisher: '', publicationYear: 2026, category: 'Technology' };
        this.loadBooks(1);
      },
      error: (err) => {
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
