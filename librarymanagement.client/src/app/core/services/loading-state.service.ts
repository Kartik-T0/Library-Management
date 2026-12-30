import { Injectable, Signal, computed, signal } from '@angular/core';
import { Observable, finalize } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class LoadingStateService {
  private readonly activeCounts = signal<Record<string, number>>({});

  isLoading(key: string): Signal<boolean> {
    return computed(() => (this.activeCounts()[key] ?? 0) > 0);
  }

  start(key: string): void {
    this.activeCounts.update((map) => ({
      ...map,
      [key]: (map[key] ?? 0) + 1
    }));
  }

  stop(key: string): void {
    this.activeCounts.update((map) => {
      const nextCount = (map[key] ?? 0) - 1;
      if (nextCount <= 0) {
        const { [key]: _, ...rest } = map;
        return rest;
      }
      return { ...map, [key]: nextCount };
    });
  }

  track<T>(key: string, source$: Observable<T>): Observable<T> {
    this.start(key);
    return source$.pipe(finalize(() => this.stop(key)));
  }
}
