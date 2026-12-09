import { afterEach, describe, expect, it, vi } from 'vitest';
import { playRestChime, resetRestChimeForTests, unlockAudio } from './restChime';

function createFakeAudioContext() {
  const started: number[] = [];
  const resume = vi.fn(() => Promise.resolve());
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  });

  class FakeAudioContext {
    state = 'suspended';
    currentTime = 0;
    destination = {};
    resume = resume;
    createGain() {
      return { gain: param(), connect: vi.fn() };
    }
    createOscillator() {
      return {
        type: 'sine',
        frequency: param(),
        connect: vi.fn(),
        start: (time: number) => started.push(time),
        stop: vi.fn(),
      };
    }
    createBuffer() {
      return {};
    }
    createBufferSource() {
      return { buffer: null, connect: vi.fn(), start: vi.fn() };
    }
  }

  return { FakeAudioContext, started, resume };
}

afterEach(() => {
  vi.unstubAllGlobals();
  resetRestChimeForTests();
});

describe('rest chime', () => {
  it('resumes a suspended audio context when unlocked from a gesture', () => {
    const fake = createFakeAudioContext();
    vi.stubGlobal('AudioContext', fake.FakeAudioContext);

    unlockAudio();

    expect(fake.resume).toHaveBeenCalled();
  });

  it('plays a two-strike chime with synthesised oscillators', () => {
    const fake = createFakeAudioContext();
    vi.stubGlobal('AudioContext', fake.FakeAudioContext);

    playRestChime();

    expect(fake.started.length).toBe(6);
  });

  it('does nothing when Web Audio is unavailable', () => {
    vi.stubGlobal('AudioContext', undefined);

    expect(() => playRestChime()).not.toThrow();
    expect(() => unlockAudio()).not.toThrow();
  });
});
