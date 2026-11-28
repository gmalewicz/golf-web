import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {

  const KEY = 'golf-theme-mode';

  beforeEach(() => {
    localStorage.removeItem(KEY);
    TestBed.resetTestingModule();
  });

  afterEach(() => {
    localStorage.removeItem(KEY);
    document.documentElement.removeAttribute('data-bs-theme');
    document.documentElement.style.colorScheme = '';
  });

  it('should default to system mode', () => {
    expect(TestBed.inject(ThemeService).mode()).toBe('system');
  });

  it('should cycle system -> light -> dark -> system and persist explicit choices', () => {
    const service = TestBed.inject(ThemeService);

    service.cycle();
    expect(service.mode()).toBe('light');
    expect(localStorage.getItem(KEY)).toBe('light');

    service.cycle();
    expect(service.mode()).toBe('dark');
    expect(localStorage.getItem(KEY)).toBe('dark');

    service.cycle();
    expect(service.mode()).toBe('system');
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('should restore the stored mode', () => {
    localStorage.setItem(KEY, 'dark');
    expect(TestBed.inject(ThemeService).mode()).toBe('dark');
  });

  it('should apply data-bs-theme and color-scheme to the root element', () => {
    const service = TestBed.inject(ThemeService);

    service.cycle(); // light
    TestBed.tick();
    expect(document.documentElement.getAttribute('data-bs-theme')).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');

    service.cycle(); // dark
    TestBed.tick();
    expect(document.documentElement.getAttribute('data-bs-theme')).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
  });
});
