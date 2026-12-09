import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getColorPalette,
  getThemePreference,
  initializeColorPalette,
  initializeThemePreference,
  setColorPalette,
  setThemePreference,
} from './theme';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.palette;
});

describe('theme preference', () => {
  it('persists and applies an explicit theme', () => {
    setThemePreference('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('treeninguabiline-theme')).toBe('dark');
  });

  it('uses system when the saved value is missing or invalid', () => {
    localStorage.setItem('treeninguabiline-theme', 'sepia');
    expect(getThemePreference()).toBe('system');
  });

  it('applies system on startup when no valid preference was saved', () => {
    localStorage.setItem('treeninguabiline-theme', 'sepia');
    expect(initializeThemePreference()).toBe('system');
    expect(document.documentElement.dataset.theme).toBe('system');
  });

  it('keeps the system preference when browser storage is unavailable', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
    expect(() => setThemePreference('system')).not.toThrow();
    expect(document.documentElement.dataset.theme).toBe('system');
  });
});

describe('color palette', () => {
  it('persists and applies a chosen palette', () => {
    setColorPalette('valukoda');
    expect(document.documentElement.dataset.palette).toBe('valukoda');
    expect(localStorage.getItem('treeninguabiline-palette')).toBe('valukoda');
    expect(getColorPalette()).toBe('valukoda');
  });

  it('falls back to the forest palette when the saved value is unknown', () => {
    localStorage.setItem('treeninguabiline-palette', 'sepia');
    expect(initializeColorPalette()).toBe('mets');
    expect(document.documentElement.dataset.palette).toBe('mets');
  });

  it('keeps working when browser storage is unavailable', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
    expect(getColorPalette()).toBe('mets');
    expect(() => setColorPalette('fjord')).not.toThrow();
    expect(document.documentElement.dataset.palette).toBe('fjord');
  });
});
