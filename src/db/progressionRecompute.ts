import { recomputeProgressionFromHistory } from '../domain/progression';
import { db } from './appDb';
import type { SetResultRecord } from './types';

export async function correctHistoricalSetResult(
  setResultId: string,
  changes: Pick<SetResultRecord, 'status' | 'completedReps'> & Partial<Pick<SetResultRecord, 'usedWeight'>>,
) {
  await db.transaction('rw', [db.setResults, db.sessionExercises, db.sessions, db.dayExercises], async () => {
    const result = await db.setResults.get(setResultId);
    if (!result) {
      throw new Error(`Set result ${setResultId} was not found.`);
    }

    const sessionExercise = await db.sessionExercises.get(result.workoutSessionExerciseId);
    if (!sessionExercise) {
      throw new Error(`Session exercise ${result.workoutSessionExerciseId} was not found.`);
    }

    const session = await db.sessions.get(sessionExercise.workoutSessionId);
    if (!session || session.status !== 'completed') {
      throw new Error('Only completed session results can be corrected.');
    }

    const owner = await db.dayExercises.get(sessionExercise.dayExerciseId);
    if (!owner) {
      throw new Error(`Progression owner ${sessionExercise.dayExerciseId} was not found.`);
    }

    await db.setResults.update(setResultId, changes);

    if ((await recomputeOwnerTarget(owner.id)) === 'no-history') {
      throw new Error(`Progression owner ${owner.id} has no completed history.`);
    }
  });
}

type RecomputeOutcome = 'updated' | 'record' | 'no-history';

/** Recomputes a day-exercise target from the completed history. Must run inside a transaction. */
async function recomputeOwnerTarget(ownerId: string): Promise<RecomputeOutcome> {
  const [completedSessions, sessionExercises, setResults] = await Promise.all([
    db.sessions.where('status').equals('completed').toArray(),
    db.sessionExercises.toArray(),
    db.setResults.toArray(),
  ]);
  const sessionById = new Map(completedSessions.map((item) => [item.id, item]));
  const resultsBySessionExercise = new Map<string, SetResultRecord[]>();
  for (const setResult of setResults) {
    const current = resultsBySessionExercise.get(setResult.workoutSessionExerciseId) ?? [];
    current.push(setResult);
    resultsBySessionExercise.set(setResult.workoutSessionExerciseId, current);
  }

  const recomputed = recomputeProgressionFromHistory({
    dayExerciseId: ownerId,
    entries: sessionExercises.flatMap((item) => {
      const completedSession = sessionById.get(item.workoutSessionId);
      return completedSession
        ? [{ session: completedSession, sessionExercise: item, results: resultsBySessionExercise.get(item.id) ?? [] }]
        : [];
    }),
  });
  if (!recomputed) {
    return 'no-history';
  }

  if (recomputed.decision.reason === 'record') {
    // Record exercises have no target to recompute; history changes only alter the derived record.
    return 'record';
  }

  const { nextTarget } = recomputed.decision;
  await db.dayExercises.update(ownerId, {
    targetRepsMin: nextTarget.targetRepsMin,
    targetRepsMax: nextTarget.targetRepsMax,
    currentWeight: nextTarget.currentWeight,
    weightStep: nextTarget.weightStep,
    updatedAt: new Date().toISOString(),
  });
  return 'updated';
}

/**
 * Deletes a finished workout with its exercises, sets and snapshots, then recomputes the progression
 * targets of every plan exercise it touched. When no qualifying history remains for an exercise, its
 * target goes back to the one the deleted workout started from.
 */
export async function deleteWorkoutSession(sessionId: string) {
  await db.transaction(
    'rw',
    [db.sessions, db.sessionExercises, db.setResults, db.setResultRevisions, db.sessionSnapshots, db.dayExercises],
    async () => {
      const session = await db.sessions.get(sessionId);
      if (!session) {
        throw new Error(`Session ${sessionId} was not found.`);
      }
      if (session.status === 'active') {
        throw new Error('An active workout cannot be deleted from history.');
      }

      const sessionExercises = await db.sessionExercises.where('workoutSessionId').equals(sessionId).toArray();
      const sessionExerciseIds = sessionExercises.map((item) => item.id);
      const setResultIds = sessionExerciseIds.length === 0
        ? []
        : await db.setResults.where('workoutSessionExerciseId').anyOf(sessionExerciseIds).primaryKeys();

      if (setResultIds.length > 0) {
        await db.setResultRevisions.where('setResultId').anyOf(setResultIds as string[]).delete();
        await db.setResults.bulkDelete(setResultIds);
      }
      await db.sessionExercises.bulkDelete(sessionExerciseIds);
      await db.sessionSnapshots.where('workoutSessionId').equals(sessionId).delete();
      await db.sessions.delete(sessionId);

      if (session.status !== 'completed') {
        // Only completed workouts feed progression, so nothing else changes.
        return;
      }

      const recomputedOwners = new Set<string>();
      for (const sessionExercise of sessionExercises) {
        if (recomputedOwners.has(sessionExercise.dayExerciseId)) continue;
        recomputedOwners.add(sessionExercise.dayExerciseId);
        const owner = await db.dayExercises.get(sessionExercise.dayExerciseId);
        if (!owner) continue;
        const outcome = await recomputeOwnerTarget(owner.id);
        if (outcome === 'no-history' && owner.repMode !== 'record' && sessionExercise.repMode !== 'record') {
          await db.dayExercises.update(owner.id, {
            targetRepsMin: sessionExercise.targetRepsMin,
            targetRepsMax: sessionExercise.targetRepsMax,
            currentWeight: sessionExercise.currentWeight,
            weightStep: sessionExercise.weightStep,
            updatedAt: new Date().toISOString(),
          });
        }
      }
    },
  );
}
