import { describe, expect, it } from 'vitest';
import {
  collectLoggedSets,
  detectPersonalRecords,
  estimateOneRepMax,
  exerciseProgressionSeries,
  formatPersonalRecord,
  periodStart,
  volumeByExercise,
  volumeByPeriod,
  type StrengthHistory,
} from './strengthStats';

type SetSpec = { reps: number; weight: number | null; setKind?: 'work' | 'warmup' };

function buildHistory(
  workouts: Array<{
    id: string;
    performedAt: string;
    status?: 'completed' | 'partial' | 'active' | 'aborted';
    exercises: Array<{ exerciseId: string | null; dayExerciseId?: string; name?: string; repMode?: 'fixed' | 'record' | 'duration-fixed'; currentWeight?: number; sets: SetSpec[] }>;
  }>,
): StrengthHistory {
  const history = { sessions: [], sessionExercises: [], setResults: [] } as {
    sessions: StrengthHistory['sessions'][number][];
    sessionExercises: StrengthHistory['sessionExercises'][number][];
    setResults: StrengthHistory['setResults'][number][];
  };
  for (const workout of workouts) {
    history.sessions.push({ id: workout.id, performedAt: workout.performedAt, status: workout.status ?? 'completed' });
    workout.exercises.forEach((exercise, exerciseIndex) => {
      const sessionExerciseId = `${workout.id}-ex${exerciseIndex}`;
      history.sessionExercises.push({
        id: sessionExerciseId,
        workoutSessionId: workout.id,
        dayExerciseId: exercise.dayExerciseId ?? `day-${exercise.exerciseId}`,
        exerciseId: exercise.exerciseId,
        exerciseName: exercise.name ?? `Harjutus ${exercise.exerciseId}`,
        repMode: exercise.repMode ?? 'fixed',
        currentWeight: exercise.currentWeight ?? 0,
      });
      exercise.sets.forEach((set, setIndex) => {
        history.setResults.push({
          id: `${sessionExerciseId}-s${setIndex}`,
          workoutSessionExerciseId: sessionExerciseId,
          completedReps: set.reps,
          usedWeight: set.weight,
          setKind: set.setKind,
        });
      });
    });
  }
  return history;
}

describe('estimateOneRepMax', () => {
  it('uses the Epley formula and returns the weight itself for a single rep', () => {
    expect(estimateOneRepMax(100, 1)).toBe(100);
    expect(estimateOneRepMax(100, 5)).toBe(116.7);
    expect(estimateOneRepMax(60, 10)).toBe(80);
  });

  it('gives no estimate for bodyweight sets or very high repetitions', () => {
    expect(estimateOneRepMax(0, 5)).toBeNull();
    expect(estimateOneRepMax(24, 13)).toBeNull();
  });
});

describe('collectLoggedSets', () => {
  it('ignores warm-ups, duration exercises, empty sets and unfinished workouts', () => {
    const history = buildHistory([
      { id: 'done', performedAt: '2026-11-02T10:00:00.000Z', exercises: [
        { exerciseId: 'squat', sets: [{ reps: 5, weight: 100 }, { reps: 10, weight: 40, setKind: 'warmup' }, { reps: 0, weight: 100 }] },
        { exerciseId: 'plank', repMode: 'duration-fixed', sets: [{ reps: 2, weight: null }] },
      ] },
      { id: 'active', performedAt: '2026-11-03T10:00:00.000Z', status: 'active', exercises: [{ exerciseId: 'squat', sets: [{ reps: 5, weight: 110 }] }] },
      { id: 'aborted', performedAt: '2026-11-04T10:00:00.000Z', status: 'aborted', exercises: [{ exerciseId: 'squat', sets: [{ reps: 5, weight: 120 }] }] },
    ]);

    expect(collectLoggedSets(history).map((set) => set.setResultId)).toEqual(['done-ex0-s0']);
    expect(collectLoggedSets(history, { includeSessionIds: ['active'] })).toHaveLength(2);
  });

  it('falls back to the planned weight and resolves old rows through the day exercise', () => {
    const history = buildHistory([
      { id: 'old', performedAt: '2026-11-02T10:00:00.000Z', exercises: [{ exerciseId: null, dayExerciseId: 'day-1', currentWeight: 50, sets: [{ reps: 8, weight: null }] }] },
    ]);
    history.dayExercises = [{ id: 'day-1', exerciseId: 'row' }];

    expect(collectLoggedSets(history)).toEqual([expect.objectContaining({ exerciseId: 'row', weight: 50, reps: 8 })]);
  });
});

describe('exerciseProgressionSeries', () => {
  it('returns one point per workout with top weight, best e1RM, best reps and tonnage', () => {
    const history = buildHistory([
      { id: 'b', performedAt: '2026-11-09T10:00:00.000Z', exercises: [{ exerciseId: 'bench', sets: [{ reps: 5, weight: 62.5 }, { reps: 3, weight: 65 }] }] },
      { id: 'a', performedAt: '2026-11-02T10:00:00.000Z', status: 'partial', exercises: [{ exerciseId: 'bench', sets: [{ reps: 8, weight: 60 }, { reps: 6, weight: 60 }] }] },
    ]);

    expect(exerciseProgressionSeries(history, 'bench')).toEqual([
      { sessionId: 'a', performedAt: '2026-11-02T10:00:00.000Z', topWeight: 60, bestE1rm: 76, bestReps: 8, volume: 840, setCount: 2 },
      { sessionId: 'b', performedAt: '2026-11-09T10:00:00.000Z', topWeight: 65, bestE1rm: 72.9, bestReps: 5, volume: 507.5, setCount: 2 },
    ]);
  });

  it('keeps bodyweight and high-rep record workouts without an e1RM', () => {
    const history = buildHistory([
      { id: 'kb', performedAt: '2026-11-02T10:00:00.000Z', exercises: [{ exerciseId: 'swing', repMode: 'record', sets: [{ reps: 34, weight: 24 }] }] },
    ]);

    expect(exerciseProgressionSeries(history, 'swing')[0]).toMatchObject({ bestE1rm: null, bestReps: 34, topWeight: 24, volume: 816 });
  });
});

describe('detectPersonalRecords', () => {
  const earlier = { id: 'w1', performedAt: '2026-11-02T10:00:00.000Z', exercises: [{ exerciseId: 'squat', name: 'Kükk', sets: [{ reps: 5, weight: 100 }] }] };

  it('flags a heavier weight and a higher estimated 1RM in an active workout', () => {
    const history = buildHistory([
      earlier,
      { id: 'today', performedAt: '2026-11-09T10:00:00.000Z', status: 'active', exercises: [{ exerciseId: 'squat', name: 'Kükk', sets: [{ reps: 3, weight: 105 }, { reps: 6, weight: 100 }] }] },
    ]);

    const records = detectPersonalRecords(history, 'today');
    expect(records).toEqual([
      expect.objectContaining({ kind: 'weight', value: 105, previous: 100, reps: 3 }),
      expect.objectContaining({ kind: 'e1rm', value: 120, previous: 116.7, reps: 6, weight: 100 }),
    ]);
    expect(formatPersonalRecord(records[0])).toBe('Uus raskuse rekord: 105 kg × 3 (varem 100 kg)');
    expect(formatPersonalRecord(records[1])).toBe('Uus hinnanguline 1RM: 120 kg (100 kg × 6, varem 116,7 kg)');
  });

  it('gives no record the first time an exercise is logged or when nothing improves', () => {
    expect(detectPersonalRecords(buildHistory([earlier]), 'w1')).toEqual([]);
    const history = buildHistory([
      earlier,
      { id: 'same', performedAt: '2026-11-09T10:00:00.000Z', exercises: [{ exerciseId: 'squat', sets: [{ reps: 5, weight: 100 }] }] },
    ]);
    expect(detectPersonalRecords(history, 'same')).toEqual([]);
  });

  it('only compares against workouts performed before the given one', () => {
    const history = buildHistory([
      earlier,
      { id: 'later', performedAt: '2026-11-16T10:00:00.000Z', exercises: [{ exerciseId: 'squat', sets: [{ reps: 5, weight: 120 }] }] },
      { id: 'middle', performedAt: '2026-11-09T10:00:00.000Z', exercises: [{ exerciseId: 'squat', sets: [{ reps: 5, weight: 110 }] }] },
    ]);

    expect(detectPersonalRecords(history, 'middle').map((record) => record.previous)).toEqual([100, 116.7]);
  });
});

describe('volume analysis', () => {
  const history = buildHistory([
    { id: 'w1', performedAt: '2026-11-02T10:00:00.000Z', exercises: [
      { exerciseId: 'squat', name: 'Kükk', sets: [{ reps: 5, weight: 100 }, { reps: 5, weight: 100 }] },
      { exerciseId: 'pullup', name: 'Lõuatõmme', sets: [{ reps: 8, weight: 0 }] },
    ] },
    { id: 'w2', performedAt: '2026-11-05T10:00:00.000Z', exercises: [{ exerciseId: 'bench', name: 'Surumine', sets: [{ reps: 10, weight: 50 }] }] },
    { id: 'w3', performedAt: '2026-11-12T10:00:00.000Z', exercises: [{ exerciseId: 'squat', name: 'Kükk', sets: [{ reps: 5, weight: 110 }] }] },
  ]);
  const sets = collectLoggedSets(history);

  it('starts weeks on Monday and months on the first day', () => {
    expect(periodStart(new Date(2026, 10, 8, 20), 'week')).toEqual(new Date(2026, 10, 2));
    expect(periodStart(new Date(2026, 10, 8, 20), 'month')).toEqual(new Date(2026, 10, 1));
  });

  it('sums tonnage per week and keeps empty weeks', () => {
    const buckets = volumeByPeriod(sets, 'week', 3, new Date(2026, 10, 18, 12));
    expect(buckets.map((bucket) => [bucket.key, bucket.volume, bucket.setCount, bucket.sessionCount])).toEqual([
      ['2026-11-02', 1500, 4, 2],
      ['2026-11-09', 550, 1, 1],
      ['2026-11-16', 0, 0, 0],
    ]);
  });

  it('sums tonnage per month', () => {
    const buckets = volumeByPeriod(sets, 'month', 2, new Date(2026, 10, 18, 12));
    expect(buckets.map((bucket) => [bucket.key, bucket.volume])).toEqual([['2026-10-01', 0], ['2026-11-01', 2050]]);
  });

  it('ranks exercises by tonnage inside a period', () => {
    expect(volumeByExercise(sets, new Date(2026, 10, 2), new Date(2026, 10, 9))).toEqual([
      { exerciseId: 'squat', exerciseName: 'Kükk', volume: 1000, setCount: 2, reps: 10 },
      { exerciseId: 'bench', exerciseName: 'Surumine', volume: 500, setCount: 1, reps: 10 },
      { exerciseId: 'pullup', exerciseName: 'Lõuatõmme', volume: 0, setCount: 1, reps: 8 },
    ]);
  });
});
