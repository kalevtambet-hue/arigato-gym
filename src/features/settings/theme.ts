export type ThemePreference = 'system' | 'light' | 'dark';

const storageKey = 'treeninguabiline-theme';

function isThemePreference(value: string | null): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

export function getThemePreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(storageKey);
    return isThemePreference(stored) ? stored : 'system';
  } catch {
    return 'system';
  }
}

export function applyThemePreference(preference: ThemePreference) {
  document.documentElement.dataset.theme = preference;
}

export function setThemePreference(preference: ThemePreference) {
  try {
    localStorage.setItem(storageKey, preference);
  } catch {
    // Theme selection remains usable in privacy-restricted browser contexts.
  }
  applyThemePreference(preference);
}

export function initializeThemePreference() {
  const preference = getThemePreference();
  applyThemePreference(preference);
  return preference;
}

export type ColorPalette =
  | 'mets'
  | 'valukoda'
  | 'fjord'
  | 'ootrenn'
  | 'titan'
  | 'heritage'
  | 'nordicsteel';

export const colorPalettes: { value: ColorPalette; label: string }[] = [
  { value: 'mets', label: 'Mets (roheline)' },
  { value: 'valukoda', label: 'Valukoda (grafiit ja oranž)' },
  { value: 'fjord', label: 'Fjord (tumesinine ja koobalt)' },
  { value: 'ootrenn', label: 'Öötrenn (must, lilla ja laim)' },
  { value: 'titan', label: 'Titan (grafiit ja kollane, katseline)' },
  { value: 'heritage', label: 'Heritage (veinipruun ja roosa, katseline)' },
  { value: 'nordicsteel', label: 'Nordic Steel (teras ja türkiis, katseline)' },
];

const paletteStorageKey = 'treeninguabiline-palette';

function isColorPalette(value: string | null): value is ColorPalette {
  return colorPalettes.some((palette) => palette.value === value);
}

export function getColorPalette(): ColorPalette {
  try {
    const stored = localStorage.getItem(paletteStorageKey);
    return isColorPalette(stored) ? stored : 'mets';
  } catch {
    return 'mets';
  }
}

export function applyColorPalette(palette: ColorPalette) {
  document.documentElement.dataset.palette = palette;
}

export function setColorPalette(palette: ColorPalette) {
  try {
    localStorage.setItem(paletteStorageKey, palette);
  } catch {
    // Palette selection remains usable in privacy-restricted browser contexts.
  }
  applyColorPalette(palette);
}

export function initializeColorPalette() {
  const palette = getColorPalette();
  applyColorPalette(palette);
  return palette;
}
