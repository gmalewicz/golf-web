import { Injectable, computed, effect, signal } from '@angular/core';

export type ThemeMode = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'golf-theme-mode';
const MODES: ThemeMode[] = ['system', 'light', 'dark'];

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly media = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
  private readonly systemDark = signal(this.media?.matches ?? false);

  readonly mode = signal<ThemeMode>(this.readStoredMode());
  readonly resolved = computed<'light' | 'dark'>(() => this.resolve(this.mode(), this.systemDark()));

  constructor() {
    this.media?.addEventListener('change', e => this.systemDark.set(e.matches));
    effect(() => this.apply(this.mode(), this.resolved()));
  }

  // Cycles System -> Light -> Dark -> System.
  cycle(): void {
    const next = MODES[(MODES.indexOf(this.mode()) + 1) % MODES.length];
    this.mode.set(next);
    try {
      if (next === 'system') {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, next);
      }
    } catch {
      // storage unavailable (private mode): keep the choice for this session only
    }
  }

  private readStoredMode(): ThemeMode {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored === 'light' || stored === 'dark' ? stored : 'system';
    } catch {
      return 'system';
    }
  }

  private resolve(mode: ThemeMode, systemDark: boolean): 'light' | 'dark' {
    if (mode === 'system') {
      return systemDark ? 'dark' : 'light';
    }
    return mode;
  }

  private apply(mode: ThemeMode, resolved: 'light' | 'dark'): void {
    const root = document.documentElement;
    root.dataset['bsTheme'] = resolved;
    // Material M3 uses light-dark(), which follows the CSS color-scheme property.
    root.style.colorScheme = mode === 'system' ? 'light dark' : mode;
  }
}
