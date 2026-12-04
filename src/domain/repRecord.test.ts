import { describe, expect, it } from 'vitest';
import type { RepRecordInput } from './repRecord';
import { findRepRecord, formatRepRecord, isNewRepRecord } from './repRecord';

function exercise(id: string, sessionId: string, overrides: Partial<RepRecordInput['sessionExercises'][number]> = {}) {
  return { id, workoutSessionId: sessionId, exerciseId: 'kb', repMode: 'record' as const, currentWeight: 24, ...overrides };
}

function set(id: string, sessionExerciseId: string, completedReps: number, usedWeight: number | null = 24) {
  return { id, workoutSessionExerciseId: sessionExerciseId, completedReps, usedWeight };
}

const baseInput: RepRecordInput = {
  exerciseId: 'kb',
  sessions: [
    { id: 's1', performedAt: '2026-11-01T10:00:00.000Z', status: 'completed' },
    { id: 's2', performedAt: '2026-11-05T10:00:00.000Z', status: 'partial' },
    { id: 's3', performedAt: '2026-11-08T10:00:00.000Z', status: 'aborted' },
    { id: 'active', performedAt: '2026-12-04T10:00:00.000Z', status: 'active' },
  ],
  sessionExercises: [
    exercise('e1', 's1'),
    exercise('e2', 's2'),
    exercise('e3', 's3'),
    exercise('e-active', 'active'),
  ],
  setResults: [
    set('e1-1', 'e1', 30),
    set('e1-2', 'e1', 34),
    set('e2-1', 'e2', 33),
    set('e3-1', 'e3', 50),
    set('e-active-1', 'e-active', 60),
  ],
};

describe('findRepRecord', () => {
  it('returns the most repetitions in one set from finished workouts only', () => {
    const summary = findRepRecord(baseInput, 24);

    expect(summary.atWeight).toMatchObject({ reps: 34, weight: 24, sessionId: 's1', setResultId: 'e1-2' });
    expect(summary.best).toMatchObject({ reps: 34 });
  });

  it('counts partial workouts towards the record', () => {
    const summary = findRepRecord({ ...baseInput, setResults: [...baseInput.setResults, set('e2-2', 'e2', 38)] }, 24);

    expect(summary.atWeight).toMatchObject({ reps: 38, sessionId: 's2' });
  });

  it('keeps records per weight and reports the best set at any weight separately', () => {
    const summary = findRepRecord(
      { ...baseInput, setResults: [...baseInput.setResults, set('e2-2', 'e2', 20, 32)] },
      32,
    );

    expect(summary.atWeight).toMatchObject({ reps: 20, weight: 32 });
    expect(summary.best).toMatchObject({ reps: 34, weight: 24 });
    expect(findRepRecord(baseInput, 16).atWeight).toBeNull();
  });

  it('falls back to the planned weight when a set has no recorded weight', () => {
    const summary = findRepRecord({ ...baseInput, setResults: [set('e1-1', 'e1', 12, null)] }, 24);

    expect(summary.atWeight).toMatchObject({ reps: 12, weight: 24 });
  });

  it('includes repetitions logged before the exercise became a record exercise but ignores durations, other exercises and warm-ups', () => {
    const summary = findRepRecord(
      {
        ...baseInput,
        sessionExercises: [
          exercise('e1', 's1', { repMode: 'fixed' }),
          exercise('e2', 's2', { repMode: 'duration-fixed' }),
          exercise('other', 's1', { exerciseId: 'other' }),
        ],
        setResults: [
          set('e1-1', 'e1', 15),
          set('e2-1', 'e2', 90),
          set('other-1', 'other', 99),
          { ...set('e1-w', 'e1', 40), setKind: 'warmup' as const },
        ],
      },
      24,
    );

    expect(summary.atWeight).toMatchObject({ reps: 15, setResultId: 'e1-1' });
  });

  it('keeps the first time the record was reached when tied', () => {
    const summary = findRepRecord({ ...baseInput, setResults: [set('e2-1', 'e2', 34), set('e1-2', 'e1', 34)] }, 24);

    expect(summary.atWeight?.sessionId).toBe('s1');
  });

  it('returns no record without history', () => {
    expect(findRepRecord({ ...baseInput, setResults: [] }, 24)).toEqual({ atWeight: null, best: null });
  });
});

describe('isNewRepRecord', () => {
  it('only treats a higher repetition count as a new record', () => {
    const previous = { reps: 34, weight: 24, performedAt: '', sessionId: 's1', setResultId: 'x' };

    expect(isNewRepRecord(35, previous)).toBe(true);
    expect(isNewRepRecord(34, previous)).toBe(false);
    expect(isNewRepRecord(1, null)).toBe(true);
    expect(isNewRepRecord(0, null)).toBe(false);
  });
});

describe('formatRepRecord', () => {
  it('omits the weight for bodyweight records', () => {
    expect(formatRepRecord({ reps: 34, weight: 24, performedAt: '', sessionId: '', setResultId: '' })).toBe('34 kordust · 24 kg');
    expect(formatRepRecord({ reps: 20, weight: 0, performedAt: '', sessionId: '', setResultId: '' })).toBe('20 kordust');
  });
});
