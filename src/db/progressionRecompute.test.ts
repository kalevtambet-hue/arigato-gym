import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from './appDb';
import { correctHistoricalSetResult, deleteWorkoutSession } from './progressionRecompute';
import { deriveExercisePerformance } from '../domain/exercisePerformance';

describe('correctHistoricalSetResult', () => {
  beforeEach(async () => {
    await db.transaction('rw', [db.setResults, db.sessionExercises, db.sessions, db.dayExercises, db.workoutDays], async () => {
      await Promise.all([db.setResults.clear(), db.sessionExercises.clear(), db.sessions.clear(), db.dayExercises.clear(), db.workoutDays.clear()]);
    });
  });

  afterEach(async () => {
    await db.transaction('rw', [db.setResults, db.sessionExercises, db.sessions, db.dayExercises, db.workoutDays], async () => {
      await Promise.all([db.setResults.clear(), db.sessionExercises.clear(), db.sessions.clear(), db.dayExercises.clear(), db.workoutDays.clear()]);
    });
  });

  async function addCompletedSession(params: { sessionId: string; sessionExerciseId: string; dayExerciseId: string; performedAt: string }) {
    const { sessionId, sessionExerciseId, dayExerciseId, performedAt } = params;
    await db.sessions.add({
      id: sessionId, workoutDayId: 'day', performedAt, status: 'completed', createdAt: performedAt, updatedAt: performedAt,
    });
    await db.sessionExercises.add({
      id: sessionExerciseId, workoutSessionId: sessionId, dayExerciseId, exerciseName: 'Chest Press', machineNumber: '12',
      targetSets: 3, successesRequired: 2, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15,
      currentWeight: 80, weightStep: 2.5, orderIndex: 0,
    });
    await db.setResults.bulkAdd([1, 2, 3].map((setNumber) => ({
      id: `${sessionExerciseId}-${setNumber}`, workoutSessionExerciseId: sessionExerciseId, setNumber,
      status: 'success' as const, completedReps: 15, usedWeight: 80,
    })));
  }

  it('corrects a completed set and atomically recomputes only its linked day-exercise target', async () => {
    const timestamp = '2026-01-01T10:00:00.000Z';
    await db.workoutDays.add({ id: 'day', name: 'Päev', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp });
    await db.dayExercises.bulkAdd([
      { id: 'owner-a', workoutDayId: 'day', exerciseId: 'same-exercise', sortOrder: 0, targetSets: 3, successesRequired: 2, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 82.5, weightStep: 2.5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp },
      { id: 'owner-b', workoutDayId: 'day', exerciseId: 'same-exercise', sortOrder: 1, targetSets: 3, successesRequired: 2, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 60, weightStep: 2.5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp },
    ]);
    await addCompletedSession({ sessionId: 'session-a1', sessionExerciseId: 'session-exercise-a1', dayExerciseId: 'owner-a', performedAt: '2026-01-01T10:00:00.000Z' });
    await addCompletedSession({ sessionId: 'session-a2', sessionExerciseId: 'session-exercise-a2', dayExerciseId: 'owner-a', performedAt: '2026-01-02T10:00:00.000Z' });

    await correctHistoricalSetResult('session-exercise-a1-1', { status: 'failed', completedReps: 12 });

    expect(await db.setResults.get('session-exercise-a1-1')).toMatchObject({ status: 'failed', completedReps: 12 });
    expect(await db.dayExercises.get('owner-a')).toMatchObject({ currentWeight: 80 });
    expect(await db.dayExercises.get('owner-b')).toMatchObject({ currentWeight: 60 });
  });

  it('rolls back a correction when its linked progression owner is missing', async () => {
    await addCompletedSession({ sessionId: 'orphan-session', sessionExerciseId: 'orphan-exercise', dayExerciseId: 'missing-owner', performedAt: '2026-01-01T10:00:00.000Z' });

    await expect(correctHistoricalSetResult('orphan-exercise-1', { status: 'failed', completedReps: 12 })).rejects.toThrow('Progression owner');
    expect(await db.setResults.get('orphan-exercise-1')).toMatchObject({ status: 'success', completedReps: 15 });
  });

  it('changes derived highest-load evidence after a historical load correction without a PR counter', async () => {
    const timestamp = '2026-01-01T10:00:00.000Z';
    await db.workoutDays.add({ id: 'day', name: 'Päev', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp });
    await db.dayExercises.add({ id: 'owner', workoutDayId: 'day', exerciseId: 'chest', sortOrder: 0, targetSets: 1, successesRequired: 1, repMode: 'fixed', targetRepsMin: 10, targetRepsMax: 10, currentWeight: 80, weightStep: 2.5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp });
    await db.sessions.bulkAdd([
      { id: 'first', workoutDayId: 'day', performedAt: '2026-01-01T10:00:00.000Z', status: 'completed', createdAt: timestamp, updatedAt: timestamp },
      { id: 'second', workoutDayId: 'day', performedAt: '2026-01-02T10:00:00.000Z', status: 'completed', createdAt: timestamp, updatedAt: timestamp },
    ]);
    await db.sessionExercises.bulkAdd([
      { id: 'first-exercise', workoutSessionId: 'first', dayExerciseId: 'owner', exerciseId: 'chest', exerciseName: 'Chest Press', machineNumber: '12', targetSets: 1, successesRequired: 1, repMode: 'fixed', targetRepsMin: 10, targetRepsMax: 10, currentWeight: 85, weightStep: 2.5, orderIndex: 0 },
      { id: 'second-exercise', workoutSessionId: 'second', dayExerciseId: 'owner', exerciseId: 'chest', exerciseName: 'Chest Press', machineNumber: '12', targetSets: 1, successesRequired: 1, repMode: 'fixed', targetRepsMin: 10, targetRepsMax: 10, currentWeight: 80, weightStep: 2.5, orderIndex: 0 },
    ]);
    await db.setResults.bulkAdd([
      { id: 'first-set', workoutSessionExerciseId: 'first-exercise', setNumber: 1, status: 'success', completedReps: 10, usedWeight: 85 },
      { id: 'second-set', workoutSessionExerciseId: 'second-exercise', setNumber: 1, status: 'success', completedReps: 10, usedWeight: 80 },
    ]);

    const before = deriveExercisePerformance({ exerciseId: 'chest', sessions: await db.sessions.toArray(), sessionExercises: await db.sessionExercises.toArray(), setResults: await db.setResults.toArray() });
    expect(before).toMatchObject({ highestLoad: { value: 85, setResultId: 'first-set' } });

    await correctHistoricalSetResult('first-set', { status: 'success', completedReps: 10, usedWeight: 75 });

    const after = deriveExercisePerformance({ exerciseId: 'chest', sessions: await db.sessions.toArray(), sessionExercises: await db.sessionExercises.toArray(), setResults: await db.setResults.toArray() });
    expect(after).toMatchObject({ highestLoad: { value: 80, setResultId: 'second-set' } });
  });

  it('corrects a duration result through live Dexie data and recomputes its duration target', async () => {
    const timestamp = '2026-01-01T10:00:00.000Z';
    await db.workoutDays.add({ id: 'day', name: 'Päev', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp });
    await db.dayExercises.add({ id: 'duration-owner', workoutDayId: 'day', exerciseId: 'plank', sortOrder: 0, targetSets: 1, successesRequired: 1, repMode: 'duration-fixed', targetRepsMin: 60, targetRepsMax: 60, currentWeight: 0, weightStep: 5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp });
    await db.sessions.add({ id: 'duration-session', workoutDayId: 'day', performedAt: timestamp, status: 'completed', createdAt: timestamp, updatedAt: timestamp });
    await db.sessionExercises.add({ id: 'duration-exercise', workoutSessionId: 'duration-session', dayExerciseId: 'duration-owner', exerciseId: 'plank', exerciseName: 'Plank', machineNumber: '', targetSets: 1, successesRequired: 1, repMode: 'duration-fixed', targetRepsMin: 60, targetRepsMax: 60, currentWeight: 0, weightStep: 5, orderIndex: 0 });
    await db.setResults.add({ id: 'duration-set', workoutSessionExerciseId: 'duration-exercise', setNumber: 1, status: 'success', completedReps: 60, usedWeight: null });

    await correctHistoricalSetResult('duration-set', { status: 'success', completedReps: 70 });

    expect(await db.setResults.get('duration-set')).toMatchObject({ status: 'success', completedReps: 70, usedWeight: null });
    expect(await db.dayExercises.get('duration-owner')).toMatchObject({ targetRepsMin: 65, targetRepsMax: 65, currentWeight: 0 });
  });
  it('corrects a record-exercise set without touching the planned weight', async () => {
    const timestamp = '2026-01-01T10:00:00.000Z';
    await db.workoutDays.add({ id: 'day', name: 'Päev', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp });
    await db.dayExercises.add({ id: 'kb-owner', workoutDayId: 'day', exerciseId: 'kb', sortOrder: 0, targetSets: 1, successesRequired: 1, repMode: 'record', targetRepsMin: 10, targetRepsMax: 10, currentWeight: 28, weightStep: 4, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp });
    await db.sessions.add({ id: 'kb-session', workoutDayId: 'day', performedAt: timestamp, status: 'completed', createdAt: timestamp, updatedAt: timestamp });
    await db.sessionExercises.add({ id: 'kb-exercise', workoutSessionId: 'kb-session', dayExerciseId: 'kb-owner', exerciseId: 'kb', exerciseName: 'Sangpomm', machineNumber: '', targetSets: 1, successesRequired: 1, repMode: 'record', targetRepsMin: 10, targetRepsMax: 10, currentWeight: 24, weightStep: 4, orderIndex: 0 });
    await db.setResults.add({ id: 'kb-set', workoutSessionExerciseId: 'kb-exercise', setNumber: 1, status: 'success', completedReps: 34, usedWeight: 24 });

    await correctHistoricalSetResult('kb-set', { status: 'success', completedReps: 36, usedWeight: 24 });

    expect(await db.setResults.get('kb-set')).toMatchObject({ completedReps: 36 });
    expect(await db.dayExercises.get('kb-owner')).toMatchObject({ currentWeight: 28, targetRepsMin: 10 });
  });
});

describe('deleteWorkoutSession', () => {
  const timestamp = '2026-01-01T10:00:00.000Z';
  const tables = () => [db.setResults, db.setResultRevisions, db.sessionSnapshots, db.sessionExercises, db.sessions, db.dayExercises, db.workoutDays];

  beforeEach(async () => {
    await db.transaction('rw', tables(), async () => {
      await Promise.all(tables().map((table) => table.clear()));
    });
    await db.workoutDays.add({ id: 'day', name: 'Päev', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp });
    await db.dayExercises.add({ id: 'owner', workoutDayId: 'day', exerciseId: 'chest', sortOrder: 0, targetSets: 1, successesRequired: 1, repMode: 'fixed', targetRepsMin: 10, targetRepsMax: 10, currentWeight: 85, weightStep: 2.5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp });
  });

  async function addSession(id: string, performedAt: string, weight: number, status: 'completed' | 'aborted' = 'completed') {
    await db.sessions.add({ id, workoutDayId: 'day', performedAt, status, createdAt: performedAt, updatedAt: performedAt });
    await db.sessionExercises.add({ id: `${id}-exercise`, workoutSessionId: id, dayExerciseId: 'owner', exerciseId: 'chest', exerciseName: 'Chest Press', machineNumber: '12', targetSets: 1, successesRequired: 1, repMode: 'fixed', targetRepsMin: 10, targetRepsMax: 10, currentWeight: weight, weightStep: 2.5, orderIndex: 0 });
    await db.setResults.add({ id: `${id}-set`, workoutSessionExerciseId: `${id}-exercise`, setNumber: 1, status: 'success', completedReps: 10, usedWeight: weight });
  }

  it('removes the workout with its exercises, sets, revisions and snapshots', async () => {
    await addSession('keep', '2026-01-01T10:00:00.000Z', 80);
    await addSession('test', '2026-01-02T10:00:00.000Z', 82.5);
    await db.setResultRevisions.add({ id: 'rev', setResultId: 'test-set', revision: 1, recordedAt: timestamp, reason: 'created', result: null });
    await db.sessionSnapshots.add({ id: 'snap', workoutSessionId: 'test', kind: 'completed', capturedAt: timestamp, workoutDayId: 'day', workoutDayName: 'Päev', sessionExercises: [] });

    await deleteWorkoutSession('test');

    expect(await db.sessions.get('test')).toBeUndefined();
    expect(await db.sessionExercises.get('test-exercise')).toBeUndefined();
    expect(await db.setResults.get('test-set')).toBeUndefined();
    expect(await db.setResultRevisions.get('rev')).toBeUndefined();
    expect(await db.sessionSnapshots.get('snap')).toBeUndefined();
    expect(await db.sessions.get('keep')).toBeDefined();
    expect(await db.setResults.get('keep-set')).toBeDefined();
  });

  it('recomputes the target from the remaining history', async () => {
    await addSession('keep', '2026-01-01T10:00:00.000Z', 80);
    await addSession('test', '2026-01-02T10:00:00.000Z', 82.5);

    await deleteWorkoutSession('test');

    expect(await db.dayExercises.get('owner')).toMatchObject({ currentWeight: 82.5 });
  });

  it('restores the starting target when the deleted workout was the only history', async () => {
    await addSession('test', '2026-01-02T10:00:00.000Z', 80);

    await deleteWorkoutSession('test');

    expect(await db.dayExercises.get('owner')).toMatchObject({ currentWeight: 80, targetRepsMin: 10 });
  });

  it('leaves the target alone when deleting an aborted workout', async () => {
    await addSession('test', '2026-01-02T10:00:00.000Z', 70, 'aborted');

    await deleteWorkoutSession('test');

    expect(await db.sessions.get('test')).toBeUndefined();
    expect(await db.dayExercises.get('owner')).toMatchObject({ currentWeight: 85 });
  });

  it('refuses to delete an active workout', async () => {
    await db.sessions.add({ id: 'active', workoutDayId: 'day', performedAt: timestamp, status: 'active', createdAt: timestamp, updatedAt: timestamp });

    await expect(deleteWorkoutSession('active')).rejects.toThrow('active workout');
    expect(await db.sessions.get('active')).toBeDefined();
  });
});
