import type { RepMode, SetResultRecord, WorkoutSessionExerciseRecord, WorkoutSessionRecord } from '../db/types';
import { isDurationMode } from './targetMode';

type RecordSession = Pick<WorkoutSessionRecord, 'id' | 'performedAt' | 'status'>;
type RecordSessionExercise = Pick<
  WorkoutSessionExerciseRecord,
  'id' | 'workoutSessionId' | 'exerciseId' | 'repMode' | 'currentWeight'
>;
type RecordSetResult = Pick<
  SetResultRecord,
  'id' | 'workoutSessionExerciseId' | 'completedReps' | 'usedWeight' | 'setKind'
>;

export type RepRecordInput = {
  exerciseId: string;
  sessions: readonly RecordSession[];
  sessionExercises: readonly RecordSessionExercise[];
  setResults: readonly RecordSetResult[];
};

export type RepRecord = {
  reps: number;
  weight: number;
  performedAt: string;
  sessionId: string;
  setResultId: string;
};

export type RepRecordSummary = {
  /** Most repetitions in one set at exactly the requested weight. */
  atWeight: RepRecord | null;
  /** Most repetitions in one set at any weight. */
  best: RepRecord | null;
};

function isFinishedSession(session: RecordSession) {
  return session.status === 'completed' || session.status === 'partial';
}

function isWorkSet(result: RecordSetResult) {
  return result.setKind == null || result.setKind === 'work';
}

function isBetter(candidate: RepRecord, current: RepRecord | null) {
  if (!current) return true;
  if (candidate.reps !== current.reps) return candidate.reps > current.reps;
  if (candidate.performedAt !== current.performedAt) return candidate.performedAt < current.performedAt;
  return candidate.setResultId < current.setResultId;
}

/**
 * The personal record is the most repetitions recorded in a single work set of
 * a finished (completed or partial) workout. Every repetition-based set counts,
 * whatever target mode it was logged under, because `completedReps` is what was
 * actually done. Active and cancelled workouts are ignored, so the result is
 * the record *before* today's workout. Ties keep the earliest set, i.e. the
 * moment the record was first reached.
 */
export function findRepRecord(input: RepRecordInput, weight: number | null): RepRecordSummary {
  const sessionsById = new Map(
    input.sessions.filter(isFinishedSession).map((session) => [session.id, session] as const),
  );
  const exercisesById = new Map(
    input.sessionExercises
      .filter(
        (item) =>
          item.exerciseId === input.exerciseId &&
          !isDurationMode(item.repMode as RepMode) &&
          sessionsById.has(item.workoutSessionId),
      )
      .map((item) => [item.id, item] as const),
  );

  let best: RepRecord | null = null;
  let atWeight: RepRecord | null = null;
  for (const result of input.setResults) {
    const exercise = exercisesById.get(result.workoutSessionExerciseId);
    if (!exercise || !isWorkSet(result) || !(result.completedReps > 0)) continue;
    const session = sessionsById.get(exercise.workoutSessionId);
    if (!session) continue;

    const candidate: RepRecord = {
      reps: result.completedReps,
      weight: result.usedWeight ?? exercise.currentWeight,
      performedAt: session.performedAt,
      sessionId: session.id,
      setResultId: result.id,
    };
    if (isBetter(candidate, best)) best = candidate;
    if (weight != null && candidate.weight === weight && isBetter(candidate, atWeight)) atWeight = candidate;
  }

  return { atWeight, best };
}

/** True when `reps` beats the previous record (or there was none yet). */
export function isNewRepRecord(reps: number, previous: RepRecord | null) {
  return reps > 0 && (previous == null || reps > previous.reps);
}

export function formatRepRecord(record: RepRecord) {
  return record.weight > 0 ? `${record.reps} kordust · ${record.weight} kg` : `${record.reps} kordust`;
}
