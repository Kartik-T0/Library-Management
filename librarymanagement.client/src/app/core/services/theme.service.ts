import { Injectable, signal } from '@angular/core';

export type AppLanguage = 'en' | 'hi';
export type AppFontSize = 'small' | 'medium' | 'large';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly isDark = signal<boolean>(localStorage.getItem('folio_theme') === 'dark');
  readonly lang = signal<AppLanguage>((localStorage.getItem('folio_lang') as AppLanguage) === 'hi' ? 'hi' : 'en');
  readonly fontSize = signal<AppFontSize>(this.readInitialFontSize());

  constructor() {
    this.applyTheme(this.isDark());
    this.applyLang(this.lang());
    this.applyFontSize(this.fontSize());
  }

  toggle(): void {
    this.setDark(!this.isDark());
  }

  setDark(dark: boolean): void {
    this.isDark.set(dark);
    localStorage.setItem('folio_theme', dark ? 'dark' : 'light');
    this.applyTheme(dark);
  }

  setLang(next: AppLanguage): void {
    this.lang.set(next);
    localStorage.setItem('folio_lang', next);
    this.applyLang(next);
  }

  setFontSize(next: AppFontSize): void {
    this.fontSize.set(next);
    localStorage.setItem('folio_font_size', next);
    this.applyFontSize(next);
  }

  t(en: string, hi: string): string {
    return this.lang() === 'hi' ? hi : en;
  }

  private readInitialFontSize(): AppFontSize {
    const saved = localStorage.getItem('folio_font_size');
    return saved === 'small' || saved === 'large' ? saved : 'medium';
  }

  private applyTheme(dark: boolean): void {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  }

  private applyLang(lang: AppLanguage): void {
    document.documentElement.setAttribute('lang', lang);
  }

  private applyFontSize(size: AppFontSize): void {
    document.documentElement.setAttribute('data-font-size', size);
  }
}
