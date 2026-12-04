import { createId } from '../lib/id';
import type { WorkoutSessionExerciseRecord } from '../db/types';
import type { SessionSeed } from './types';

export function buildSessionExercises(
  workoutSessionId: string,
  dayExercises: SessionSeed[],
): WorkoutSessionExerciseRecord[] {
  return [...dayExercises]
    .sort((left, right) => left.sortOrder - right.sortOrder)
    .map((item, index) => ({
      id: createId('session-exercise'),
      workoutSessionId,
      dayExerciseId: item.id,
      exerciseId: item.exerciseId,
      exerciseName: item.exerciseName,
      machineNumber: item.machineNumber,
      // A workout needs at least one set; guards against invalid stored plans (e.g. 0 or -6).
      targetSets: Math.max(1, Math.floor(item.targetSets) || 1),
      successesRequired: item.successesRequired,
      repMode: item.repMode,
      targetRepsMin: item.targetRepsMin,
      targetRepsMax: item.targetRepsMax,
      currentWeight: item.currentWeight,
      weightStep: item.weightStep,
      primaryTargetGroup: item.primaryTargetGroup ?? '',
      secondaryTargetGroups: item.secondaryTargetGroups ?? [],
      orderIndex: index,
      performedOrder: null,
    }));
}
