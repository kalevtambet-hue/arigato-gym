import { afterEach, describe, expect, it } from 'vitest';
import { getRestEndSoundEnabled, setRestEndSoundEnabled } from './restEndSound';

afterEach(() => {
  localStorage.clear();
});

describe('rest end sound setting', () => {
  it('is enabled when no preference is stored', () => {
    expect(getRestEndSoundEnabled()).toBe(true);
  });

  it('persists turning the sound off and on again', () => {
    setRestEndSoundEnabled(false);
    expect(localStorage.getItem('treeninguabiline-rest-end-sound')).toBe('false');
    expect(getRestEndSoundEnabled()).toBe(false);

    setRestEndSoundEnabled(true);
    expect(getRestEndSoundEnabled()).toBe(true);
  });
});
