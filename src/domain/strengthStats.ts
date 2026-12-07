import type {
  DayExerciseRecord,
  RepMode,
  SetResultRecord,
  WorkoutSessionExerciseRecord,
  WorkoutSessionRecord,
} from '../db/types';
import { isDurationMode } from './targetMode';

type StatsSession = Pick<WorkoutSessionRecord, 'id' | 'performedAt' | 'status'>;
type StatsSessionExercise = Pick<
  WorkoutSessionExerciseRecord,
  'id' | 'workoutSessionId' | 'dayExerciseId' | 'exerciseId' | 'exerciseName' | 'repMode' | 'currentWeight'
>;
type StatsSetResult = Pick<
  SetResultRecord,
  'id' | 'workoutSessionExerciseId' | 'completedReps' | 'usedWeight' | 'setKind'
>;

export type StrengthHistory = {
  sessions: readonly StatsSession[];
  sessionExercises: readonly StatsSessionExercise[];
  setResults: readonly StatsSetResult[];
  /** Used only to resolve the exercise of old session rows that have no exerciseId. */
  dayExercises?: readonly Pick<DayExerciseRecord, 'id' | 'exerciseId'>[];
};

/** Above this many repetitions an estimated 1RM is too unreliable to show. */
export const E1RM_MAX_REPS = 12;

/**
 * Estimated one-repetition maximum with the Epley formula
 * (weight × (1 + reps / 30)). One repetition is the weight itself. Returns null
 * for bodyweight sets (no load) and for sets above E1RM_MAX_REPS repetitions.
 */
export function estimateOneRepMax(weight: number, reps: number): number | null {
  if (!(weight > 0) || !(reps > 0) || reps > E1RM_MAX_REPS) return null;
  if (reps === 1) return weight;
  return roundToTenth(weight * (1 + reps / 30));
}

function roundToTenth(value: number) {
  return Math.round(value * 10) / 10;
}

function isFinishedSession(session: StatsSession) {
  return session.status === 'completed' || session.status === 'partial';
}

function isWorkSet(result: StatsSetResult) {
  return result.setKind == null || result.setKind === 'work';
}

export type LoggedSet = {
  setResultId: string;
  sessionId: string;
  performedAt: string;
  exerciseId: string;
  exerciseName: string;
  reps: number;
  weight: number;
  e1rm: number | null;
};

/**
 * Every repetition-based work set with at least one repetition. Warm-ups,
 * duration exercises and sets of active or cancelled workouts are left out.
 * A failed set still counts, because the repetitions in it were really done.
 * `includeSessionIds` lets an active workout join, e.g. for its own summary.
 */
export function collectLoggedSets(
  history: StrengthHistory,
  options: { includeSessionIds?: readonly string[] } = {},
): LoggedSet[] {
  const included = new Set(options.includeSessionIds ?? []);
  const sessionsById = new Map(
    history.sessions
      .filter((session) => isFinishedSession(session) || included.has(session.id))
      .map((session) => [session.id, session] as const),
  );
  const dayExerciseOwner = new Map((history.dayExercises ?? []).map((item) => [item.id, item.exerciseId] as const));
  const exercisesById = new Map<string, StatsSessionExercise & { resolvedExerciseId: string }>();
  for (const item of history.sessionExercises) {
    if (isDurationMode(item.repMode as RepMode) || !sessionsById.has(item.workoutSessionId)) continue;
    const resolvedExerciseId = item.exerciseId ?? dayExerciseOwner.get(item.dayExerciseId) ?? null;
    if (!resolvedExerciseId) continue;
    exercisesById.set(item.id, { ...item, resolvedExerciseId });
  }

  const sets: LoggedSet[] = [];
  for (const result of history.setResults) {
    const exercise = exercisesById.get(result.workoutSessionExerciseId);
    if (!exercise || !isWorkSet(result) || !(result.completedReps > 0)) continue;
    const session = sessionsById.get(exercise.workoutSessionId);
    if (!session) continue;
    const weight = Math.max(0, result.usedWeight ?? exercise.currentWeight ?? 0);
    sets.push({
      setResultId: result.id,
      sessionId: session.id,
      performedAt: session.performedAt,
      exerciseId: exercise.resolvedExerciseId,
      exerciseName: exercise.exerciseName,
      reps: result.completedReps,
      weight,
      e1rm: estimateOneRepMax(weight, result.completedReps),
    });
  }
  return sets;
}

export type ExerciseSessionPoint = {
  sessionId: string;
  performedAt: string;
  /** Heaviest weight in one set. */
  topWeight: number;
  /** Best estimated 1RM of the workout, null when no set qualifies. */
  bestE1rm: number | null;
  /** Most repetitions in one set. */
  bestReps: number;
  /** Tonnage: sum of reps × weight. */
  volume: number;
  setCount: number;
};

/** One point per finished workout of the exercise, oldest first. */
export function exerciseProgressionSeries(history: StrengthHistory, exerciseId: string): ExerciseSessionPoint[] {
  const bySession = new Map<string, ExerciseSessionPoint>();
  for (const set of collectLoggedSets(history)) {
    if (set.exerciseId !== exerciseId) continue;
    const point = bySession.get(set.sessionId) ?? {
      sessionId: set.sessionId,
      performedAt: set.performedAt,
      topWeight: 0,
      bestE1rm: null,
      bestReps: 0,
      volume: 0,
      setCount: 0,
    };
    point.topWeight = Math.max(point.topWeight, set.weight);
    if (set.e1rm != null) point.bestE1rm = Math.max(point.bestE1rm ?? 0, set.e1rm);
    point.bestReps = Math.max(point.bestReps, set.reps);
    point.volume = roundToTenth(point.volume + set.reps * set.weight);
    point.setCount += 1;
    bySession.set(set.sessionId, point);
  }
  return [...bySession.values()].sort((left, right) =>
    left.performedAt === right.performedAt
      ? left.sessionId.localeCompare(right.sessionId)
      : left.performedAt.localeCompare(right.performedAt),
  );
}

export type PersonalRecordKind = 'weight' | 'e1rm';

export type PersonalRecord = {
  exerciseId: string;
  exerciseName: string;
  kind: PersonalRecordKind;
  value: number;
  previous: number;
  /** The set that set the record. */
  reps: number;
  weight: number;
};

/**
 * Records that `sessionId` broke: a heavier weight than ever before, or a
 * higher estimated 1RM. Only finished workouts performed no later than this
 * one are compared, so an exercise logged for the first time gets no record
 * (there is nothing to beat).
 * The session itself may still be active.
 */
export function detectPersonalRecords(history: StrengthHistory, sessionId: string): PersonalRecord[] {
  const session = history.sessions.find((item) => item.id === sessionId);
  if (!session) return [];
  const sets = collectLoggedSets(history, { includeSessionIds: [sessionId] });
  const isEarlier = (set: LoggedSet) => set.sessionId !== sessionId && set.performedAt <= session.performedAt;

  const previousWeight = new Map<string, number>();
  const previousE1rm = new Map<string, number>();
  for (const set of sets) {
    if (!isEarlier(set)) continue;
    previousWeight.set(set.exerciseId, Math.max(previousWeight.get(set.exerciseId) ?? 0, set.weight));
    if (set.e1rm != null) previousE1rm.set(set.exerciseId, Math.max(previousE1rm.get(set.exerciseId) ?? 0, set.e1rm));
  }

  const bestToday = new Map<string, { weight?: LoggedSet; e1rm?: LoggedSet }>();
  for (const set of sets) {
    if (set.sessionId !== sessionId) continue;
    const best = bestToday.get(set.exerciseId) ?? {};
    if (!best.weight || set.weight > best.weight.weight || (set.weight === best.weight.weight && set.reps > best.weight.reps)) {
      best.weight = set;
    }
    if (set.e1rm != null && (!best.e1rm || set.e1rm > (best.e1rm.e1rm ?? 0))) best.e1rm = set;
    bestToday.set(set.exerciseId, best);
  }

  const records: PersonalRecord[] = [];
  for (const [exerciseId, best] of bestToday) {
    const priorWeight = previousWeight.get(exerciseId);
    if (best.weight && priorWeight != null && best.weight.weight > 0 && best.weight.weight > priorWeight) {
      records.push({
        exerciseId,
        exerciseName: best.weight.exerciseName,
        kind: 'weight',
        value: best.weight.weight,
        previous: priorWeight,
        reps: best.weight.reps,
        weight: best.weight.weight,
      });
    }
    const priorE1rm = previousE1rm.get(exerciseId);
    if (best.e1rm?.e1rm != null && priorE1rm != null && best.e1rm.e1rm > priorE1rm) {
      records.push({
        exerciseId,
        exerciseName: best.e1rm.exerciseName,
        kind: 'e1rm',
        value: best.e1rm.e1rm,
        previous: priorE1rm,
        reps: best.e1rm.reps,
        weight: best.e1rm.weight,
      });
    }
  }
  return records;
}

export function formatKg(value: number) {
  return `${String(roundToTenth(value)).replace('.', ',')} kg`;
}

export function formatPersonalRecord(record: PersonalRecord) {
  if (record.kind === 'weight') {
    return `Uus raskuse rekord: ${formatKg(record.value)} × ${record.reps} (varem ${formatKg(record.previous)})`;
  }
  return `Uus hinnanguline 1RM: ${formatKg(record.value)} (${formatKg(record.weight)} × ${record.reps}, varem ${formatKg(record.previous)})`;
}

export type VolumePeriod = 'week' | 'month';

export type VolumeBucket = {
  /** Local start date of the period, YYYY-MM-DD. */
  key: string;
  start: Date;
  volume: number;
  setCount: number;
  sessionCount: number;
};

function localDateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Start of the local week (Monday) or month that contains `date`. */
export function periodStart(date: Date, period: VolumePeriod) {
  if (period === 'month') return new Date(date.getFullYear(), date.getMonth(), 1);
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const daysSinceMonday = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - daysSinceMonday);
  return start;
}

function shiftPeriod(start: Date, period: VolumePeriod, amount: number) {
  return period === 'month'
    ? new Date(start.getFullYear(), start.getMonth() + amount, 1)
    : new Date(start.getFullYear(), start.getMonth(), start.getDate() + amount * 7);
}

/**
 * Tonnage per local week (Monday–Sunday) or calendar month, for the `count`
 * periods that end with the one containing `now`, oldest first. Empty periods
 * are kept as zero so the chart has no gaps.
 */
export function volumeByPeriod(
  sets: readonly LoggedSet[],
  period: VolumePeriod,
  count: number,
  now: Date = new Date(),
): VolumeBucket[] {
  const current = periodStart(now, period);
  const buckets: VolumeBucket[] = [];
  const byKey = new Map<string, VolumeBucket & { sessions: Set<string> }>();
  for (let index = count - 1; index >= 0; index -= 1) {
    const start = shiftPeriod(current, period, -index);
    const bucket = { key: localDateKey(start), start, volume: 0, setCount: 0, sessionCount: 0, sessions: new Set<string>() };
    byKey.set(bucket.key, bucket);
  }
  for (const set of sets) {
    const bucket = byKey.get(localDateKey(periodStart(new Date(set.performedAt), period)));
    if (!bucket) continue;
    bucket.volume = roundToTenth(bucket.volume + set.reps * set.weight);
    bucket.setCount += 1;
    bucket.sessions.add(set.sessionId);
  }
  for (const bucket of byKey.values()) {
    const { sessions, ...rest } = bucket;
    buckets.push({ ...rest, sessionCount: sessions.size });
  }
  return buckets;
}

export type ExerciseVolume = {
  exerciseId: string;
  exerciseName: string;
  volume: number;
  setCount: number;
  reps: number;
};

/** Tonnage per exercise for sets inside [from, to), largest first. */
export function volumeByExercise(sets: readonly LoggedSet[], from: Date, to: Date): ExerciseVolume[] {
  const byExercise = new Map<string, ExerciseVolume & { latestAt: string }>();
  for (const set of sets) {
    const performed = new Date(set.performedAt);
    if (performed < from || performed >= to) continue;
    const entry = byExercise.get(set.exerciseId) ?? {
      exerciseId: set.exerciseId,
      exerciseName: set.exerciseName,
      volume: 0,
      setCount: 0,
      reps: 0,
      latestAt: '',
    };
    entry.volume = roundToTenth(entry.volume + set.reps * set.weight);
    entry.setCount += 1;
    entry.reps += set.reps;
    if (set.performedAt >= entry.latestAt) {
      entry.latestAt = set.performedAt;
      entry.exerciseName = set.exerciseName;
    }
    byExercise.set(set.exerciseId, entry);
  }
  return [...byExercise.values()]
    .map(({ latestAt: _latestAt, ...rest }) => rest)
    .sort((left, right) => right.volume - left.volume || left.exerciseName.localeCompare(right.exerciseName, 'et'));
}

export function nextPeriodStart(start: Date, period: VolumePeriod) {
  return shiftPeriod(start, period, 1);
}

/**
 * Number of calendar months from the month of the earliest set up to and
 * including the month containing `now`. At least 1.
 */
export function monthsSinceFirstSet(sets: readonly LoggedSet[], now: Date = new Date()) {
  if (sets.length === 0) return 1;
  const earliest = sets.reduce((min, set) => (set.performedAt < min ? set.performedAt : min), sets[0].performedAt);
  const first = new Date(earliest);
  const months = (now.getFullYear() - first.getFullYear()) * 12 + (now.getMonth() - first.getMonth()) + 1;
  return Math.max(1, months);
}

export type VolumeTotals = { volume: number; setCount: number; sessionCount: number };

/** Total tonnage, set count and workout count over all given sets. */
export function volumeTotals(sets: readonly LoggedSet[]): VolumeTotals {
  const sessions = new Set<string>();
  let volume = 0;
  for (const set of sets) {
    volume += set.reps * set.weight;
    sessions.add(set.sessionId);
  }
  return { volume: roundToTenth(volume), setCount: sets.length, sessionCount: sessions.size };
}
