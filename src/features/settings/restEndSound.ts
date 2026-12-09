const storageKey = 'treeninguabiline-rest-end-sound';

export function getRestEndSoundEnabled(): boolean {
  try {
    return localStorage.getItem(storageKey) !== 'false';
  } catch {
    return true;
  }
}

export function setRestEndSoundEnabled(value: boolean): void {
  try {
    localStorage.setItem(storageKey, String(value));
  } catch {
    // The setting remains usable with the fallback in privacy-restricted contexts.
  }
}
