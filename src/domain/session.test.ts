import { describe, expect, it } from 'vitest';
import { buildSessionExercises } from './session';

describe('buildSessionExercises', () => {
  it('copies day exercise data into session snapshots', () => {
    const snapshots = buildSessionExercises('session-1', [
      {
        id: 'de1',
        exerciseId: 'e1',
        exerciseName: 'Chest Press',
        machineNumber: '12',
        targetSets: 3,
        successesRequired: 2,
        repMode: 'range',
        targetRepsMin: 10,
        targetRepsMax: 15,
        currentWeight: 45,
        weightStep: 5,
        sortOrder: 0,
      },
    ]);

    expect(snapshots[0].dayExerciseId).toBe('de1');
    expect(snapshots[0].exerciseId).toBe('e1');
    expect(snapshots[0].exerciseName).toBe('Chest Press');
    expect(snapshots[0].workoutSessionId).toBe('session-1');
    expect(snapshots[0].successesRequired).toBe(2);
  });

  it('never creates a session exercise with fewer than one set', () => {
    const base = { exerciseId: 'e1', exerciseName: 'Sangpomm', machineNumber: '', successesRequired: 1, repMode: 'record' as const, targetRepsMin: 10, targetRepsMax: 10, currentWeight: 40, weightStep: 4 };
    const snapshots = buildSessionExercises('session-1', [
      { ...base, id: 'negative', targetSets: -6, sortOrder: 0 },
      { ...base, id: 'zero', targetSets: 0, sortOrder: 1 },
    ]);

    expect(snapshots.map((item) => item.targetSets)).toEqual([1, 1]);
  });
});
