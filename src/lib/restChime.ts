type AudioContextConstructor = typeof AudioContext;

let audioContext: AudioContext | null = null;

function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') {
    return null;
  }

  const candidate = window as Window & { webkitAudioContext?: AudioContextConstructor };
  return window.AudioContext ?? candidate.webkitAudioContext ?? null;
}

function getAudioContext(): AudioContext | null {
  if (audioContext && audioContext.state !== 'closed') {
    return audioContext;
  }

  const Constructor = getAudioContextConstructor();
  if (!Constructor) {
    return null;
  }

  try {
    audioContext = new Constructor();
  } catch {
    audioContext = null;
  }

  return audioContext;
}

/**
 * Browsers (iOS Safari in particular) keep audio muted until it is started
 * from a user gesture. Call this from a tap/keypress handler so that a later,
 * timer-driven chime can play.
 */
export function unlockAudio(): void {
  const context = getAudioContext();
  if (!context || context.state === 'running') {
    return;
  }

  void context.resume().catch(() => undefined);

  try {
    // A silent one-sample buffer started inside the gesture fully unlocks iOS.
    const buffer = context.createBuffer(1, 1, 22050);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.start(0);
  } catch {
    // Unlocking is best effort.
  }
}

/** Plays a short bell-like chime synthesised with WebAudio (no audio files). */
export function playRestChime(): void {
  const context = getAudioContext();
  if (!context) {
    return;
  }

  if (context.state === 'suspended') {
    void context.resume().catch(() => undefined);
  }

  try {
    const start = context.currentTime + 0.02;
    const master = context.createGain();
    master.gain.value = 0.35;
    master.connect(context.destination);

    // Two strikes (ding-ding); each strike is a fundamental plus inharmonic
    // partials with exponential decay, which reads as a small bell.
    const strikes = [
      { offset: 0, frequency: 880 },
      { offset: 0.28, frequency: 1174.66 },
    ];
    const partials = [
      { ratio: 1, gain: 1, decay: 1.4 },
      { ratio: 2.76, gain: 0.35, decay: 0.6 },
      { ratio: 5.4, gain: 0.12, decay: 0.3 },
    ];

    for (const strike of strikes) {
      for (const partial of partials) {
        const time = start + strike.offset;
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(strike.frequency * partial.ratio, time);
        gain.gain.setValueAtTime(0.0001, time);
        gain.gain.exponentialRampToValueAtTime(partial.gain, time + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, time + partial.decay);
        oscillator.connect(gain);
        gain.connect(master);
        oscillator.start(time);
        oscillator.stop(time + partial.decay + 0.05);
      }
    }
  } catch {
    // Sound is a convenience; never let it break the workout flow.
  }
}

export function resetRestChimeForTests(): void {
  audioContext = null;
}
