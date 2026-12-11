import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { db } from '../../db/appDb';
import {
  addExerciseChangeEvent,
  addExerciseNote,
  completeSessionPartially,
  ensureSeedData,
} from '../../db/repositories';
import type {
  DayExerciseRecord,
  ExerciseEventRecord,
  ExerciseRecord,
  RepMode,
  SetResultRecord,
  WorkoutSessionExerciseRecord,
  WorkoutSessionRecord,
  WorkoutDayRecord,
} from '../../db/types';
import { decideProgression, qualifyingSetEvidence, type ProgressionDecision } from '../../domain/progression';
import { countConsecutiveSuccesses } from '../../domain/consecutiveProgression';
import { getNextWorkoutExercise } from '../../domain/nextWorkoutExercise';
import { buildSessionExercises } from '../../domain/session';
import { detectPersonalRecords, formatPersonalRecord } from '../../domain/strengthStats';
import { findRepRecord, formatRepRecord, isNewRepRecord, type RepRecordInput, type RepRecordSummary } from '../../domain/repRecord';
import { formatTarget, getSuccessValue, isDurationMode, isRecordMode } from '../../domain/targetMode';
import { createId } from '../../lib/id';
import { getExerciseRestSeconds, getShowExerciseRestTimer } from '../settings/exerciseRestTimer';
import { getRestEndSoundEnabled } from '../settings/restEndSound';
import { playRestChime, unlockAudio } from '../../lib/restChime';
import { getSessionCompletionKind } from './workoutPresentation';
import { ActiveExerciseCard } from './ActiveExerciseCard';
import { HoldToConfirmButton } from '../../components/HoldToConfirmButton';
import { SetActionBar } from './SetActionBar';
import { useWakeLock } from './useWakeLock';

type DayExerciseView = DayExerciseRecord & {
  exercise?: ExerciseRecord;
};

const REST_TIMER_STORAGE_KEY = 'treeninguabiline-rest-timer';

type RestTimerKind = 'set' | 'exercise';

type PersistedRestTimer = {
  workoutSessionId: string;
  sessionExerciseId: string;
  endsAt: number;
  kind: RestTimerKind;
  durationSeconds?: number;
};

function getPreviewTargetType(mode: RepMode) {
  if (mode === 'range') return 'Vahemik';
  if (mode === 'fixed') return 'Kindel';
  if (mode === 'duration-range') return 'Kestuse vahemik';
  if (mode === 'record') return 'Rekord';
  return 'Kindel kestus';
}

function nowIso() {
  return new Date().toISOString();
}

function readPersistedRestTimer(): PersistedRestTimer | null {
  if (typeof window === 'undefined') {
    return null;
  }

  const rawValue = window.localStorage.getItem(REST_TIMER_STORAGE_KEY);
  if (!rawValue) {
    return null;
  }

  try {
    const parsed = JSON.parse(rawValue) as Partial<PersistedRestTimer>;
    if (
      typeof parsed.workoutSessionId !== 'string' ||
      typeof parsed.sessionExerciseId !== 'string' ||
      typeof parsed.endsAt !== 'number'
    ) {
      return null;
    }

    return {
      workoutSessionId: parsed.workoutSessionId,
      sessionExerciseId: parsed.sessionExerciseId,
      endsAt: parsed.endsAt,
      kind: parsed.kind === 'exercise' ? 'exercise' : 'set',
      durationSeconds:
        typeof parsed.durationSeconds === 'number' && parsed.durationSeconds > 0
          ? parsed.durationSeconds
          : undefined,
    };
  } catch {
    return null;
  }
}

function writePersistedRestTimer(timer: PersistedRestTimer | null) {
  if (typeof window === 'undefined') {
    return;
  }

  if (!timer) {
    window.localStorage.removeItem(REST_TIMER_STORAGE_KEY);
    return;
  }

  window.localStorage.setItem(REST_TIMER_STORAGE_KEY, JSON.stringify(timer));
}

function progressionTargetFor(item: WorkoutSessionExerciseRecord) {
  return {
    repMode: item.repMode,
    targetSets: item.targetSets,
    successesRequired: item.successesRequired,
    targetRepsMin: item.targetRepsMin,
    targetRepsMax: item.targetRepsMax,
    currentWeight: item.currentWeight,
    weightStep: item.weightStep,
  };
}

function formatRepsValue(repMode: RepMode, min: number, max: number) {
  if (repMode === 'record') {
    return 'max';
  }

  if (repMode === 'fixed' || repMode === 'duration-fixed') {
    return String(min);
  }

  return `${min}-${max}`;
}

type RecordHistory = Omit<RepRecordInput, 'exerciseId'>;

function repRecordFor(history: RecordHistory | undefined, exerciseId: string | null | undefined, weight: number): RepRecordSummary {
  if (!history || !exerciseId) {
    return { atWeight: null, best: null };
  }

  return findRepRecord({ ...history, exerciseId }, weight);
}

function defaultRepsFor(
  item: Pick<WorkoutSessionExerciseRecord, 'repMode' | 'targetRepsMin' | 'targetRepsMax'>,
  record: RepRecordSummary,
) {
  if (isRecordMode(item.repMode)) {
    return record.atWeight?.reps ?? record.best?.reps ?? item.targetRepsMin;
  }

  return getSuccessValue(item.repMode, item.targetRepsMin, item.targetRepsMax);
}

function formatWeightValue(weight: number) {
  return `${weight} kg`;
}

function formatRestTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}:${String(remainingSeconds).padStart(2, '0')}`;
}

const REST_TIMER_ENDING_SECONDS = 5;

function RestTimerPanel({
  label,
  remainingSeconds,
  durationSeconds,
}: {
  label: string;
  remainingSeconds: number;
  durationSeconds: number;
}) {
  const total = Math.max(durationSeconds, remainingSeconds, 1);
  const remainingPercent = Math.min(Math.max((remainingSeconds / total) * 100, 0), 100);
  const isEnding = remainingSeconds <= REST_TIMER_ENDING_SECONDS;

  return (
    <div className={`rest-timer-panel sticky-rest-timer${isEnding ? ' rest-timer-ending' : ''}`}>
      <div className="rest-timer-header">
        <strong>{label}</strong>
        <span className="rest-timer-time">{formatRestTime(remainingSeconds)}</span>
      </div>
      <div
        className="rest-timer-track"
        role="progressbar"
        aria-label={`${label}: jäänud aeg`}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={remainingSeconds}
        aria-valuetext={`${formatRestTime(remainingSeconds)} jäänud`}
      >
        <div className="rest-timer-fill" style={{ width: `${remainingPercent}%` }} />
      </div>
      <span className="rest-timer-total">Kokku {formatRestTime(durationSeconds)}</span>
    </div>
  );
}

function formatExerciseEventDescription(event: ExerciseEventRecord) {
  if (event.type === 'note') {
    return `Märkus: ${event.noteText ?? ''}`;
  }

  const label =
    event.field === 'targetSets'
      ? 'Seeriad'
      : event.field === 'targetReps'
        ? 'Kordused'
        : 'Raskus';

  return `${label} ${event.fromValue ?? ''} -> ${event.toValue ?? ''}`;
}

function getSetStates(
  targetSets: number,
  results: SetResultRecord[],
): Array<'pending' | 'success' | 'failed'> {
  const bySetNumber = new Map(results.map((item) => [item.setNumber, item.status]));

  return Array.from({ length: targetSets }, (_, index) => {
    const status = bySetNumber.get(index + 1);
    if (status === 'success') {
      return 'success';
    }
    if (status === 'failed') {
      return 'failed';
    }
    return 'pending';
  });
}

function buildHistoricalAttempts(
  item: WorkoutSessionExerciseRecord,
  completedSessions: WorkoutSessionRecord[],
  historicalSessionExercises: WorkoutSessionExerciseRecord[],
  historicalResultsByExercise: Map<string, SetResultRecord[]>,
) {
  const completedSessionsById = new Map(completedSessions.map((entry) => [entry.id, entry]));

  return historicalSessionExercises
    .filter(
      (entry) =>
        entry.dayExerciseId === item.dayExerciseId && completedSessionsById.has(entry.workoutSessionId),
    )
    .sort((left, right) => {
      const leftSession = completedSessionsById.get(left.workoutSessionId);
      const rightSession = completedSessionsById.get(right.workoutSessionId);
      return (leftSession?.performedAt ?? '').localeCompare(rightSession?.performedAt ?? '');
    })
    .flatMap((entry) => {
      const evidence = qualifyingSetEvidence(
        progressionTargetFor(entry),
        historicalResultsByExercise.get(entry.id) ?? [],
      );

      // An exercise left unfinished in a workout that was ended early is neutral: it neither counts as a
      // success nor breaks the streak of consecutive successes.
      if (!evidence.complete) {
        return [];
      }

      return [{
        matchedTarget:
          entry.repMode === item.repMode &&
          entry.targetRepsMin === item.targetRepsMin &&
          entry.targetRepsMax === item.targetRepsMax &&
          entry.currentWeight === item.currentWeight,
        success: evidence.successful && evidence.load.source !== 'mixed-actual-loads',
      }];
    });
}

function progressionDecisionFor(
  item: WorkoutSessionExerciseRecord,
  results: SetResultRecord[],
  completedSessions: WorkoutSessionRecord[],
  historicalSessionExercises: WorkoutSessionExerciseRecord[],
  historicalResultsByExercise: Map<string, SetResultRecord[]>,
) {
  const historicalAttempts = buildHistoricalAttempts(
    item,
    completedSessions,
    historicalSessionExercises,
    historicalResultsByExercise,
  );

  return decideProgression({
    target: progressionTargetFor(item),
    results,
    previousConsecutiveSuccesses: countConsecutiveSuccesses(historicalAttempts),
  });
}

async function startWorkout(workoutDayId: string) {
  const timestamp = nowIso();
  const sessionId = createId('session');
  const dayExercises = await db.dayExercises.where('workoutDayId').equals(workoutDayId).sortBy('sortOrder');
  const exerciseIds = dayExercises.map((item) => item.exerciseId);
  const exercises = await db.exercises.bulkGet(exerciseIds);
  const seeds = dayExercises.map((item, index) => ({
    id: item.id,
    exerciseId: item.exerciseId,
    exerciseName: exercises[index]?.name ?? 'Harjutus',
    machineNumber: exercises[index]?.machineNumber ?? '',
    targetSets: item.targetSets,
    successesRequired: item.successesRequired,
    repMode: item.repMode,
    targetRepsMin: item.targetRepsMin,
    targetRepsMax: item.targetRepsMax,
    currentWeight: item.currentWeight,
    weightStep: item.weightStep,
    primaryTargetGroup: exercises[index]?.primaryTargetGroup ?? '',
    secondaryTargetGroups: exercises[index]?.secondaryTargetGroups ?? [],
    sortOrder: item.sortOrder,
  }));

  await db.transaction('rw', db.sessions, db.sessionExercises, async () => {
    await db.sessions.add({
      id: sessionId,
      workoutDayId,
      performedAt: timestamp,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    await db.sessionExercises.bulkAdd(buildSessionExercises(sessionId, seeds));
  });
}

async function saveSetResult(
  sessionExercise: WorkoutSessionExerciseRecord,
  setNumber: number,
  status: SetResultRecord['status'],
  completedReps: number,
) {
  let savedResultId = '';

  await db.transaction('rw', db.setResults, db.sessionExercises, async () => {
    const freshSessionExercise = (await db.sessionExercises.get(sessionExercise.id)) ?? sessionExercise;
    const existingResults = await db.setResults
      .where('workoutSessionExerciseId')
      .equals(freshSessionExercise.id)
      .toArray();
    const persistedSetNumber = Math.max(
      setNumber,
      existingResults.reduce((maxValue, item) => Math.max(maxValue, item.setNumber), 0) + 1,
    );

    if (freshSessionExercise.performedOrder == null) {
      const sessionItems = await db.sessionExercises
        .where('workoutSessionId')
        .equals(freshSessionExercise.workoutSessionId)
        .toArray();
      const nextPerformedOrder =
        sessionItems.reduce(
          (maxValue, item) =>
            item.performedOrder == null ? maxValue : Math.max(maxValue, item.performedOrder),
          -1,
        ) + 1;

      await db.sessionExercises.update(freshSessionExercise.id, {
        performedOrder: nextPerformedOrder,
      });
    }

    savedResultId = `${freshSessionExercise.id}-${persistedSetNumber}`;

    await db.setResults.put({
      id: savedResultId,
      workoutSessionExerciseId: freshSessionExercise.id,
      setNumber: persistedSetNumber,
      status,
      completedReps,
      usedWeight: isDurationMode(freshSessionExercise.repMode) ? null : freshSessionExercise.currentWeight,
    });
  });

  return {
    id: savedResultId,
    sessionExerciseId: sessionExercise.id,
  };
}

async function updateSessionExerciseTarget(params: {
  sessionExercise: WorkoutSessionExerciseRecord;
  exerciseId: string;
  targetSets: number;
  repMode: RepMode;
  targetRepsMin: number;
  targetRepsMax: number;
  currentWeight: number;
  restSeconds: number;
}) {
  const {
    sessionExercise,
    exerciseId,
    targetSets,
    repMode,
    targetRepsMin,
    targetRepsMax,
    currentWeight,
    restSeconds,
  } = params;

  const dayExercise = await db.dayExercises.get(sessionExercise.dayExerciseId);

  await db.transaction('rw', db.sessionExercises, db.dayExercises, db.exerciseEvents, async () => {
    await db.sessionExercises.update(sessionExercise.id, {
      targetSets,
      repMode,
      targetRepsMin,
      targetRepsMax,
      currentWeight,
    });

    if (dayExercise) {
      await db.dayExercises.update(sessionExercise.dayExerciseId, {
        targetSets,
        repMode,
        targetRepsMin,
        targetRepsMax,
        currentWeight,
        restSeconds,
        updatedAt: nowIso(),
      });
    }

    if (sessionExercise.targetSets !== targetSets && exerciseId) {
      await addExerciseChangeEvent({
        exerciseId,
        sessionExerciseId: sessionExercise.id,
        actor: 'user',
        field: 'targetSets',
        fromValue: String(sessionExercise.targetSets),
        toValue: String(targetSets),
      });
    }

    const previousReps = formatRepsValue(
      sessionExercise.repMode,
      sessionExercise.targetRepsMin,
      sessionExercise.targetRepsMax,
    );
    const nextReps = formatRepsValue(repMode, targetRepsMin, targetRepsMax);
    if ((previousReps !== nextReps || sessionExercise.repMode !== repMode) && exerciseId) {
      await addExerciseChangeEvent({
        exerciseId,
        sessionExerciseId: sessionExercise.id,
        actor: 'user',
        field: 'targetReps',
        fromValue: previousReps,
        toValue: nextReps,
      });
    }

    if (sessionExercise.currentWeight !== currentWeight && !isDurationMode(repMode) && exerciseId) {
      await addExerciseChangeEvent({
        exerciseId,
        sessionExerciseId: sessionExercise.id,
        actor: 'user',
        field: 'currentWeight',
        fromValue: formatWeightValue(sessionExercise.currentWeight),
        toValue: formatWeightValue(currentWeight),
      });
    }
  });
}

async function adjustSessionExerciseWeight(params: {
  sessionExerciseId: string;
  dayExerciseId: string;
  exerciseId: string;
  weightDelta: number;
}) {
  const { sessionExerciseId, dayExerciseId, exerciseId, weightDelta } = params;
  if (weightDelta === 0) {
    return;
  }

  await db.transaction('rw', db.sessionExercises, db.dayExercises, db.exerciseEvents, async () => {
    const sessionExercise = await db.sessionExercises.get(sessionExerciseId);
    if (!sessionExercise || isDurationMode(sessionExercise.repMode)) {
      return;
    }

    const nextWeight = Math.max(0, sessionExercise.currentWeight + weightDelta);
    if (nextWeight === sessionExercise.currentWeight) {
      return;
    }

    await db.sessionExercises.update(sessionExerciseId, { currentWeight: nextWeight });
    const dayExercise = await db.dayExercises.get(dayExerciseId);
    if (dayExercise) {
      await db.dayExercises.update(dayExerciseId, { currentWeight: nextWeight, updatedAt: nowIso() });
    }
    if (exerciseId) {
      await addExerciseChangeEvent({
        exerciseId,
        sessionExerciseId,
        actor: 'user',
        field: 'currentWeight',
        fromValue: formatWeightValue(sessionExercise.currentWeight),
        toValue: formatWeightValue(nextWeight),
      });
    }
  });
}

async function completeWorkout(
  session: WorkoutSessionRecord,
  sessionExercises: WorkoutSessionExerciseRecord[],
  setResults: SetResultRecord[],
) {
  const resultsByExercise = new Map<string, SetResultRecord[]>();
  for (const result of setResults) {
    const list = resultsByExercise.get(result.workoutSessionExerciseId) ?? [];
    list.push(result);
    resultsByExercise.set(result.workoutSessionExerciseId, list);
  }

  await db.transaction('rw', db.dayExercises, db.sessions, db.sessionExercises, db.setResults, db.exerciseEvents, async () => {
    const completedSessions = await db.sessions.where('status').equals('completed').toArray();
    const historicalSessionExercises = await db.sessionExercises.toArray();
    const historicalSetResults = await db.setResults.toArray();
    const historicalResultsByExercise = new Map<string, SetResultRecord[]>();

    for (const result of historicalSetResults) {
      const list = historicalResultsByExercise.get(result.workoutSessionExerciseId) ?? [];
      list.push(result);
      historicalResultsByExercise.set(result.workoutSessionExerciseId, list);
    }

    for (const item of sessionExercises) {
      const dayExercise = await db.dayExercises.get(item.dayExerciseId);
      if (!dayExercise) {
        continue;
      }

      const decision = progressionDecisionFor(
        item,
        resultsByExercise.get(item.id) ?? [],
        completedSessions,
        historicalSessionExercises,
        historicalResultsByExercise,
      );
      if (decision.reason === 'incomplete') {
        // Unfinished exercise in a workout ended early: keep the target as it was.
        continue;
      }
      const nextTarget = decision.nextTarget;

      await addExerciseChangeEvent({
        exerciseId: dayExercise.exerciseId,
        sessionExerciseId: item.id,
        actor: 'automation',
        field: 'targetSets',
        fromValue: String(dayExercise.targetSets),
        toValue: String(nextTarget.targetSets),
      });
      await addExerciseChangeEvent({
        exerciseId: dayExercise.exerciseId,
        sessionExerciseId: item.id,
        actor: 'automation',
        field: 'targetReps',
        fromValue: formatRepsValue(item.repMode, dayExercise.targetRepsMin, dayExercise.targetRepsMax),
        toValue: formatRepsValue(nextTarget.repMode, nextTarget.targetRepsMin, nextTarget.targetRepsMax),
      });
      if (!isDurationMode(item.repMode)) {
        await addExerciseChangeEvent({
          exerciseId: dayExercise.exerciseId,
          sessionExerciseId: item.id,
          actor: 'automation',
          field: 'currentWeight',
          fromValue: formatWeightValue(dayExercise.currentWeight),
          toValue: formatWeightValue(nextTarget.currentWeight),
        });
      }

      await db.dayExercises.update(item.dayExerciseId, {
        targetRepsMin: nextTarget.targetRepsMin,
        targetRepsMax: nextTarget.targetRepsMax,
        currentWeight: nextTarget.currentWeight,
        weightStep: nextTarget.weightStep,
        updatedAt: nowIso(),
      });
    }

    await db.sessions.update(session.id, {
      status: 'completed',
      updatedAt: nowIso(),
      performedAt: nowIso(),
    });
  });
}

async function moveSessionExerciseToNext(
  targetId: string,
  sessionExercises: WorkoutSessionExerciseRecord[],
  setResults: SetResultRecord[],
) {
  const resultsCount = new Map<string, number>();
  for (const item of setResults) {
    resultsCount.set(item.workoutSessionExerciseId, (resultsCount.get(item.workoutSessionExerciseId) ?? 0) + 1);
  }

  const completed = sessionExercises.filter((item) => (resultsCount.get(item.id) ?? 0) >= item.targetSets);
  const pending = sessionExercises.filter((item) => (resultsCount.get(item.id) ?? 0) < item.targetSets);
  const target = pending.find((item) => item.id === targetId);
  if (!target) {
    return;
  }

  const reorderedPending = [target, ...pending.filter((item) => item.id !== targetId)];
  const reordered = [...completed, ...reorderedPending];

  await db.transaction('rw', db.sessionExercises, async () => {
    await Promise.all(
      reordered.map((item, index) =>
        db.sessionExercises.update(item.id, {
          orderIndex: index,
        }),
      ),
    );
  });
}

async function cancelWorkout(sessionId: string) {
  const sessionExerciseIds = await db.sessionExercises.where('workoutSessionId').equals(sessionId).primaryKeys();
  const setResultCount = sessionExerciseIds.length === 0
    ? 0
    : await db.setResults.where('workoutSessionExerciseId').anyOf(sessionExerciseIds as string[]).count();

  if (setResultCount > 0) {
    const timestamp = nowIso();
    await db.sessions.update(sessionId, {
      status: 'aborted',
      endedAtUtc: timestamp,
      updatedAt: timestamp,
    });
    return;
  }

  await db.transaction('rw', db.sessionExercises, db.sessions, async () => {
    await db.sessionExercises.where('workoutSessionId').equals(sessionId).delete();
    await db.sessions.delete(sessionId);
  });
}

async function undoSetResult(setResultId: string) {
  await db.setResults.delete(setResultId);
}

async function updateSetResult(
  setResultId: string,
  changes: Pick<SetResultRecord, 'status' | 'completedReps'>,
) {
  await db.setResults.update(setResultId, changes);
}

export function WorkoutPage() {
  useEffect(() => {
    void ensureSeedData();
  }, []);

  const workoutDays = useLiveQuery(
    () => db.workoutDays.orderBy('sortOrder').filter((item) => !item.isArchived).toArray(),
    [],
  );
  const dayExercises = useLiveQuery(() => db.dayExercises.toArray(), []);
  const exercises = useLiveQuery(() => db.exercises.toArray(), []);
  const activeSession = useLiveQuery(() => db.sessions.where('status').equals('active').first(), []);
  const hasActiveSession = Boolean(activeSession);
  useWakeLock(hasActiveSession);

  useEffect(() => {
    if (!hasActiveSession || !getRestEndSoundEnabled()) {
      return;
    }

    // Browsers only allow audio that was started from a user gesture, so
    // unlock it on any tap during the workout. The rest chime later plays
    // from a timer, outside a gesture.
    const handleGesture = () => unlockAudio();
    document.addEventListener('pointerdown', handleGesture);
    document.addEventListener('touchend', handleGesture);
    document.addEventListener('keydown', handleGesture);
    return () => {
      document.removeEventListener('pointerdown', handleGesture);
      document.removeEventListener('touchend', handleGesture);
      document.removeEventListener('keydown', handleGesture);
    };
  }, [hasActiveSession]);
  const sessionExercises = useLiveQuery<WorkoutSessionExerciseRecord[]>(
    () =>
      activeSession
        ? db.sessionExercises.where('workoutSessionId').equals(activeSession.id).sortBy('orderIndex')
        : Promise.resolve<WorkoutSessionExerciseRecord[]>([]),
    [activeSession?.id],
  );
  const setResults = useLiveQuery<SetResultRecord[]>(
    () =>
      activeSession
        ? db
            .setResults
            .where('workoutSessionExerciseId')
            .anyOf((sessionExercises ?? []).map((item) => item.id))
            .toArray()
        : Promise.resolve<SetResultRecord[]>([]),
    [activeSession?.id, sessionExercises?.length],
  );
  const exerciseEvents = useLiveQuery(() => db.exerciseEvents.toArray(), []);
  const recordHistory = useLiveQuery<RecordHistory>(async () => {
    const [sessions, historySessionExercises, historySetResults] = await Promise.all([
      db.sessions.toArray(),
      db.sessionExercises.toArray(),
      db.setResults.toArray(),
    ]);
    return { sessions, sessionExercises: historySessionExercises, setResults: historySetResults };
  }, []);
  const [failureTarget, setFailureTarget] = useState<{
    sessionExerciseId: string;
    setNumber: number;
    reps: string;
  } | null>(null);
  const [failureFormError, setFailureFormError] = useState<string | null>(null);
  const [targetEditError, setTargetEditError] = useState<string | null>(null);
  const [setEditError, setSetEditError] = useState<string | null>(null);
  const [weightEditTarget, setWeightEditTarget] = useState<{
    sessionExerciseId: string;
    exerciseId: string;
    targetSets: string;
    repMode: RepMode;
    targetRepsMin: string;
    targetRepsMax: string;
    currentWeight: string;
    restSeconds: string;
  } | null>(null);
  const [selectedDayId, setSelectedDayId] = useState<string | null>(null);
  const [notesOpenExerciseId, setNotesOpenExerciseId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [completedSummary, setCompletedSummary] = useState<
    Array<{
      id: string;
      name: string;
      decision: ProgressionDecision;
      records: string[];
    }>
  >([]);
  const [lastSavedSet, setLastSavedSet] = useState<{
    id: string;
    sessionExerciseId: string;
  } | null>(null);
  const [restTimer, setRestTimer] = useState<{
    workoutSessionId: string;
    sessionExerciseId: string;
    endsAt: number;
    remainingSeconds: number;
    durationSeconds: number;
    kind: RestTimerKind;
  } | null>(null);
  const [setEditTarget, setSetEditTarget] = useState<{
    id: string;
    sessionExerciseId: string;
    setNumber: number;
    status: SetResultRecord['status'];
    reps: string;
  } | null>(null);
  const [selectedReps, setSelectedReps] = useState<number | null>(null);
  const swipeStartX = useRef<Record<string, number>>({});
  const weightUpdateQueue = useRef<Promise<void>>(Promise.resolve());
  const failureRepsInputRef = useRef<HTMLInputElement>(null);
  const failureTargetKey = failureTarget
    ? `${failureTarget.sessionExerciseId}:${failureTarget.setNumber}`
    : null;

  useEffect(() => {
    if (!workoutDays?.length) {
      if (selectedDayId !== null) {
        setSelectedDayId(null);
      }
      return;
    }

    if (!selectedDayId || !(workoutDays ?? []).some((day) => day.id === selectedDayId)) {
      setSelectedDayId(workoutDays[0].id);
    }
  }, [selectedDayId, workoutDays]);

  useEffect(() => {
    if (!failureTargetKey) {
      return;
    }

    failureRepsInputRef.current?.focus();
    failureRepsInputRef.current?.scrollIntoView({ block: 'nearest' });
  }, [failureTargetKey]);

  const dayExerciseGroups = useMemo(() => {
    const exerciseMap = new Map((exercises ?? []).map((item) => [item.id, item]));
    const groups = new Map<string, DayExerciseView[]>();

    for (const item of dayExercises ?? []) {
      const list = groups.get(item.workoutDayId) ?? [];
      list.push({ ...item, exercise: exerciseMap.get(item.exerciseId) });
      groups.set(item.workoutDayId, list);
    }

    for (const value of groups.values()) {
      value.sort((left, right) => left.sortOrder - right.sortOrder);
    }

    return groups;
  }, [dayExercises, exercises]);

  const selectedDay = useMemo<WorkoutDayRecord | null>(
    () => (workoutDays ?? []).find((day) => day.id === selectedDayId) ?? null,
    [selectedDayId, workoutDays],
  );

  const selectedDayExercises = useMemo(
    () => (selectedDay ? dayExerciseGroups.get(selectedDay.id) ?? [] : []),
    [dayExerciseGroups, selectedDay],
  );

  const dayExerciseMap = useMemo(
    () => new Map((dayExercises ?? []).map((item) => [item.id, item])),
    [dayExercises],
  );

  const nextExercise = useMemo(() => {
    const resultsCount = new Map<string, number>();
    for (const item of setResults ?? []) {
      resultsCount.set(item.workoutSessionExerciseId, (resultsCount.get(item.workoutSessionExerciseId) ?? 0) + 1);
    }

    return getNextWorkoutExercise(
      sessionExercises ?? [],
      resultsCount,
      selectedDay?.circuitMode ?? false,
    );
  }, [selectedDay?.circuitMode, sessionExercises, setResults]);

  const upcomingExercises = useMemo(() => {
    const resultsCount = new Map<string, number>();
    for (const item of setResults ?? []) {
      resultsCount.set(item.workoutSessionExerciseId, (resultsCount.get(item.workoutSessionExerciseId) ?? 0) + 1);
    }

    return (sessionExercises ?? []).filter((item) => {
      const remaining = (resultsCount.get(item.id) ?? 0) < item.targetSets;
      return remaining && item.id !== nextExercise?.id;
    });
  }, [nextExercise?.id, sessionExercises, setResults]);

  const nextSetNumber = useMemo(() => {
    if (!nextExercise) {
      return 1;
    }

    return (setResults ?? []).filter((item) => item.workoutSessionExerciseId === nextExercise.id).length + 1;
  }, [nextExercise, setResults]);

  const nextExerciseResults = useMemo(
    () => (setResults ?? []).filter((item) => item.workoutSessionExerciseId === nextExercise?.id),
    [nextExercise?.id, setResults],
  );

  const nextExerciseSetStates = useMemo(
    () => (nextExercise ? getSetStates(nextExercise.targetSets, nextExerciseResults) : []),
    [nextExercise, nextExerciseResults],
  );

  const nextExerciseRecordId = nextExercise ? nextExercise.exerciseId ?? dayExerciseMap.get(nextExercise.dayExerciseId)?.exerciseId ?? null : null;
  const nextExerciseRecord = useMemo(
    () =>
      nextExercise && isRecordMode(nextExercise.repMode)
        ? repRecordFor(recordHistory, nextExerciseRecordId, nextExercise.currentWeight)
        : { atWeight: null, best: null },
    [nextExercise, nextExerciseRecordId, recordHistory],
  );
  const nextExerciseRepTarget = nextExercise ? defaultRepsFor(nextExercise, nextExerciseRecord) : null;
  const nextExerciseRepResetKey = nextExercise
    ? `${nextExercise.id}:${nextExercise.repMode}:${nextExercise.targetRepsMin}:${nextExercise.targetRepsMax}:${
        isRecordMode(nextExercise.repMode) ? nextExercise.currentWeight : ''
      }`
    : null;

  const sessionCompletionKind = useMemo(() => {
    const resultsByExercise = new Map<string, SetResultRecord[]>();
    for (const result of setResults ?? []) {
      const results = resultsByExercise.get(result.workoutSessionExerciseId) ?? [];
      results.push(result);
      resultsByExercise.set(result.workoutSessionExerciseId, results);
    }

    return (sessionExercises ?? []).every(
      (item) =>
        getSessionCompletionKind(item.targetSets, resultsByExercise.get(item.id) ?? []) === 'completed',
    )
      ? 'completed'
      : 'partial';
  }, [sessionExercises, setResults]);

  async function finishWorkout() {
    if (!activeSession) {
      return;
    }

    const completedSessions = await db.sessions.where('status').equals('completed').toArray();
    const historicalSessionExercises = await db.sessionExercises.toArray();
    const historicalSetResults = await db.setResults.toArray();
    const currentResultsByExercise = new Map<string, SetResultRecord[]>();
    const historicalResultsByExercise = new Map<string, SetResultRecord[]>();

    for (const result of setResults ?? []) {
      const list = currentResultsByExercise.get(result.workoutSessionExerciseId) ?? [];
      list.push(result);
      currentResultsByExercise.set(result.workoutSessionExerciseId, list);
    }

    for (const result of historicalSetResults) {
      const list = historicalResultsByExercise.get(result.workoutSessionExerciseId) ?? [];
      list.push(result);
      historicalResultsByExercise.set(result.workoutSessionExerciseId, list);
    }

    const allSessions = await db.sessions.toArray();
    const allDayExercises = await db.dayExercises.toArray();
    const personalRecords = detectPersonalRecords(
      {
        sessions: allSessions,
        sessionExercises: historicalSessionExercises,
        setResults: historicalSetResults,
        dayExercises: allDayExercises,
      },
      activeSession.id,
    );
    const recordsFor = (item: WorkoutSessionExerciseRecord) => {
      const exerciseId = item.exerciseId ?? dayExerciseMap.get(item.dayExerciseId)?.exerciseId ?? null;
      return personalRecords
        .filter((record) => record.exerciseId === exerciseId)
        .map((record) => `🏆 ${formatPersonalRecord(record)}`);
    };

    const nextSummary = (sessionExercises ?? []).map((item) => {
      const decision = progressionDecisionFor(
        item,
        currentResultsByExercise.get(item.id) ?? [],
        completedSessions,
        historicalSessionExercises,
        historicalResultsByExercise,
      );

      if (isRecordMode(item.repMode)) {
        const previous = findRepRecord(
          {
            exerciseId: item.exerciseId ?? dayExerciseMap.get(item.dayExerciseId)?.exerciseId ?? '',
            sessions: completedSessions.filter((entry) => entry.id !== activeSession.id),
            sessionExercises: historicalSessionExercises,
            setResults: historicalSetResults,
          },
          item.currentWeight,
        ).atWeight;
        const todayBest = Math.max(0, ...decision.actual.metricValues);
        const recordNote = isNewRepRecord(todayBest, previous)
          ? ` Uus rekord: ${todayBest} kordust! 🏆`
          : previous
            ? ` Rekord jääb: ${formatRepRecord(previous)}.`
            : '';
        return {
          id: item.id,
          name: item.exerciseName,
          decision: { ...decision, explanation: `${decision.explanation}${recordNote}` },
          records: recordsFor(item),
        };
      }

      return {
        id: item.id,
        name: item.exerciseName,
        decision,
        records: recordsFor(item),
      };
    });

    setCompletedSummary(nextSummary);
    await completeWorkout(activeSession, sessionExercises ?? [], setResults ?? []);
  }

  const summaryRecordCount = completedSummary.reduce((count, item) => count + item.records.length, 0);

  const progress = useMemo(() => {
    const totalExercises = (sessionExercises ?? []).length;
    const resultsCount = new Map<string, number>();

    for (const item of setResults ?? []) {
      resultsCount.set(item.workoutSessionExerciseId, (resultsCount.get(item.workoutSessionExerciseId) ?? 0) + 1);
    }

    const completedExercises = (sessionExercises ?? []).filter(
      (item) => (resultsCount.get(item.id) ?? 0) >= item.targetSets,
    ).length;

    const remainingExercises = Math.max(totalExercises - completedExercises, 0);
    const progressPercent = totalExercises > 0 ? (completedExercises / totalExercises) * 100 : 0;

    return {
      totalExercises,
      completedExercises,
      remainingExercises,
      progressPercent,
    };
  }, [sessionExercises, setResults]);

  const failureExercise = useMemo(
    () => (sessionExercises ?? []).find((item) => item.id === failureTarget?.sessionExerciseId) ?? null,
    [failureTarget?.sessionExerciseId, sessionExercises],
  );

  const nextExerciseBaseId = useMemo(
    () => (nextExercise ? dayExerciseMap.get(nextExercise.dayExerciseId)?.exerciseId ?? null : null),
    [dayExerciseMap, nextExercise],
  );

  const activeExerciseEvents = useMemo(
    () =>
      nextExerciseBaseId
        ? (exerciseEvents ?? [])
            .filter((item) => item.exerciseId === nextExerciseBaseId)
            .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
        : [],
    [exerciseEvents, nextExerciseBaseId],
  );

  useEffect(() => {
    setNotesOpenExerciseId(null);
    setNoteDraft('');
  }, [nextExercise?.id]);

  useEffect(() => {
    setSetEditTarget(null);
  }, [nextExercise?.id]);

  useEffect(() => {
    setSelectedReps(nextExerciseRepTarget);
  }, [nextExerciseRepResetKey, nextExerciseRepTarget]);

  useEffect(() => {
    if (activeSession === undefined) {
      return;
    }

    if (!activeSession) {
      writePersistedRestTimer(null);
      return;
    }

    if (restTimer) {
      return;
    }

    const persistedTimer = readPersistedRestTimer();
    if (!persistedTimer || persistedTimer.workoutSessionId !== activeSession.id) {
      return;
    }

    if (persistedTimer.kind === 'exercise' && !getShowExerciseRestTimer()) {
      writePersistedRestTimer(null);
      return;
    }

    const remainingSeconds = Math.max(Math.ceil((persistedTimer.endsAt - Date.now()) / 1000), 0);
    if (remainingSeconds <= 0) {
      writePersistedRestTimer(null);
      return;
    }

    setRestTimer({
      ...persistedTimer,
      remainingSeconds,
      durationSeconds: Math.max(persistedTimer.durationSeconds ?? remainingSeconds, remainingSeconds),
    });
  }, [activeSession, restTimer]);

  useEffect(() => {
    if (!restTimer) {
      return;
    }

    writePersistedRestTimer({
      workoutSessionId: restTimer.workoutSessionId,
      sessionExerciseId: restTimer.sessionExerciseId,
      endsAt: restTimer.endsAt,
      kind: restTimer.kind,
      durationSeconds: restTimer.durationSeconds,
    });
  }, [restTimer]);

  useEffect(() => {
    if (!restTimer || restTimer.remainingSeconds <= 0) {
      return;
    }

    const handle = window.setInterval(() => {
      const remainingSeconds = Math.max(Math.ceil((restTimer.endsAt - Date.now()) / 1000), 0);
      if (remainingSeconds <= 0) {
        writePersistedRestTimer(null);
        if (getRestEndSoundEnabled()) {
          playRestChime();
        }
        setRestTimer((current) => (current && current.endsAt === restTimer.endsAt ? null : current));
        return;
      }

      setRestTimer((current) => {
        if (!current) {
          return null;
        }

        return {
          ...current,
          remainingSeconds: Math.max(Math.ceil((current.endsAt - Date.now()) / 1000), 0),
        };
      });
    }, 1000);

    return () => window.clearInterval(handle);
  }, [restTimer]);

  async function handleSetSave(
    sessionExercise: WorkoutSessionExerciseRecord,
    setNumber: number,
    status: SetResultRecord['status'],
    completedReps: number,
  ) {
    const savedSet = await saveSetResult(sessionExercise, setNumber, status, completedReps);
    setLastSavedSet(savedSet);

    if (setNumber === sessionExercise.targetSets) {
      const resultCountByExerciseId = new Map<string, number>();
      for (const result of setResults ?? []) {
        resultCountByExerciseId.set(
          result.workoutSessionExerciseId,
          (resultCountByExerciseId.get(result.workoutSessionExerciseId) ?? 0) + 1,
        );
      }

      const followingExercise = [...(sessionExercises ?? [])]
        .sort((left, right) => left.orderIndex - right.orderIndex)
        .filter((item) => item.orderIndex > sessionExercise.orderIndex)
        .find((item) => (resultCountByExerciseId.get(item.id) ?? 0) < item.targetSets);
      const exerciseRestSeconds = getExerciseRestSeconds();

      setRestTimer(
        followingExercise && getShowExerciseRestTimer() && exerciseRestSeconds > 0
          ? {
              workoutSessionId: sessionExercise.workoutSessionId,
              sessionExerciseId: followingExercise.id,
              endsAt: Date.now() + exerciseRestSeconds * 1000,
              remainingSeconds: exerciseRestSeconds,
              durationSeconds: exerciseRestSeconds,
              kind: 'exercise',
            }
          : null,
      );
      return;
    }

    const restSeconds = dayExerciseMap.get(sessionExercise.dayExerciseId)?.restSeconds ?? 0;
    setRestTimer(
      restSeconds > 0
        ? {
            workoutSessionId: sessionExercise.workoutSessionId,
            sessionExerciseId: sessionExercise.id,
            endsAt: Date.now() + restSeconds * 1000,
            remainingSeconds: restSeconds,
            durationSeconds: restSeconds,
            kind: 'set',
          }
        : null,
    );
  }

  function updateTargetDraft(update: (current: typeof weightEditTarget) => typeof weightEditTarget) {
    setTargetEditError(null);
    setWeightEditTarget(update);
  }

  function openTargetEditor(sessionExercise: WorkoutSessionExerciseRecord, exerciseId: string) {
    setTargetEditError(null);
    setWeightEditTarget({
      sessionExerciseId: sessionExercise.id,
      exerciseId,
      targetSets: String(sessionExercise.targetSets),
      repMode: sessionExercise.repMode,
      targetRepsMin: String(sessionExercise.targetRepsMin),
      targetRepsMax: String(sessionExercise.targetRepsMax),
      currentWeight: String(sessionExercise.currentWeight),
      restSeconds: String(dayExerciseMap.get(sessionExercise.dayExerciseId)?.restSeconds ?? 60),
    });
  }

  function queueWeightAdjustment(sessionExercise: WorkoutSessionExerciseRecord, exerciseId: string, requestedWeight: number) {
    const weightDelta = requestedWeight - sessionExercise.currentWeight;
    weightUpdateQueue.current = weightUpdateQueue.current
      .catch(() => undefined)
      .then(() =>
        adjustSessionExerciseWeight({
          sessionExerciseId: sessionExercise.id,
          dayExerciseId: sessionExercise.dayExerciseId,
          exerciseId,
          weightDelta,
        }),
      );
  }

  const restTimerAndUndo = (
    <>
      {restTimer && restTimer.workoutSessionId === activeSession?.id ? (
        <RestTimerPanel
          label={restTimer.kind === 'exercise' ? 'Harjutuste vahel' : 'Puhkus'}
          remainingSeconds={restTimer.remainingSeconds}
          durationSeconds={restTimer.durationSeconds}
        />
      ) : null}
      {lastSavedSet ? (
        <div className="undo-row">
          <button
            type="button"
            className="ghost-button"
            onClick={async () => {
              await undoSetResult(lastSavedSet.id);
              setLastSavedSet(null);
              writePersistedRestTimer(null);
              setRestTimer(null);
            }}
          >
            Võta tagasi
          </button>
        </div>
      ) : null}
    </>
  );

  return (
    <section className="page workout-page">
      <div className="section-header">
        <div>
          <p className="eyebrow">Tänane logi</p>
          <h2>Tänane treening</h2>
        </div>
      </div>

      {completedSummary.length > 0 ? (
        <div className="panel">
          {summaryRecordCount > 0 ? (
            <p className="record-banner" role="status">
              {summaryRecordCount === 1
                ? 'Uus rekord! 🏆 Sel treeningul tuli 1 isiklik rekord.'
                : `Uus rekord! 🏆 Sel treeningul tuli ${summaryRecordCount} isiklikku rekordit.`}
            </p>
          ) : null}
          <h3>Järgmine siht</h3>
          <ul className="stack-list">
            {completedSummary.map((item) => (
              <li key={item.id} className="list-card">
                <strong>{item.name}</strong>
                <span>
                  {item.decision.nextTarget.targetSets} x{' '}
                  {formatTarget(
                    item.decision.nextTarget.repMode,
                    item.decision.nextTarget.targetRepsMin,
                    item.decision.nextTarget.targetRepsMax,
                    item.decision.nextTarget.currentWeight,
                  )}
                </span>
                <p className="progression-copy">{item.decision.explanation}</p>
                {item.records.map((record) => (
                  <p key={record} className="record-copy">{record}</p>
                ))}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {!activeSession ? (
        <>
          {workoutDays?.length === 0 ? (
            <p className="empty-card">
              Lisa harjutused lehel Harjutused ja treeningpäevad lehel Kavad.
            </p>
          ) : (
            <>
              <div className="panel day-picker-panel compact-panel">
                <p className="eyebrow">Valitud päev</p>
                <div className="day-tabs">
                  {(workoutDays ?? []).map((day) => (
                    <button
                      key={day.id}
                      type="button"
                      className={selectedDayId === day.id ? 'tab-chip active' : 'tab-chip'}
                      aria-pressed={selectedDayId === day.id}
                      onClick={() => setSelectedDayId(day.id)}
                    >
                      {day.name}
                    </button>
                  ))}
                </div>
                {selectedDay?.notes ? <p className="muted note-copy">{selectedDay.notes}</p> : null}
              </div>

              <div className="panel exercise-preview-panel compact-panel">
                <div className="config-head">
                  <p className="eyebrow">Päeva harjutused</p>
                  {selectedDayExercises.length > 0 ? (
                    <span className="muted">{selectedDayExercises.length} harjutust</span>
                  ) : null}
                </div>
                {selectedDayExercises.length === 0 ? null : (
                  <button
                    type="button"
                    className="primary-button compact-start-button"
                    onClick={() => {
                      if (selectedDay) {
                        void startWorkout(selectedDay.id);
                      }
                    }}
                  >
                    Alusta treeningut
                  </button>
                )}
                <ul className="stack-list preview-list">
                  {selectedDayExercises.map((item) => (
                    <li key={item.id} className="list-card workout-preview-card">
                      <div className="workout-preview-heading">
                        <strong>{item.exercise?.name ?? 'Harjutus'}</strong>
                        <span className="target-type-badge">{getPreviewTargetType(item.repMode)}</span>
                      </div>
                      <span className="muted workout-preview-target">
                        {item.targetSets} x {formatTarget(item.repMode, item.targetRepsMin, item.targetRepsMax, item.currentWeight)}
                      </span>
                      {isRecordMode(item.repMode) ? (
                        <span className="muted workout-preview-record">
                          {(() => {
                            const record = repRecordFor(recordHistory, item.exerciseId, item.currentWeight).atWeight;
                            return record ? `Rekord: ${formatRepRecord(record)}` : 'Rekordit veel pole';
                          })()}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
                {selectedDayExercises.length === 0 ? (
                  <p className="empty-card">Sellel päeval pole veel harjutusi.</p>
                ) : null}
              </div>
            </>
          )}
        </>
      ) : null}

      {activeSession && !nextExercise && (restTimer?.workoutSessionId === activeSession.id || lastSavedSet) ? (
        <div className="workout-workspace">
          <div className="workout-primary-column">
            {restTimerAndUndo}
          </div>
        </div>
      ) : null}

      {activeSession && nextExercise ? (
        <div className="workout-workspace">
          <div className="workout-primary-column">
            {restTimerAndUndo}
            <ActiveExerciseCard
            exercise={nextExercise}
            setNumber={nextSetNumber}
            setStates={nextExerciseSetStates}
            setResults={nextExerciseResults}
            selectedReps={selectedReps ?? defaultRepsFor(nextExercise, nextExerciseRecord)}
            onRepsChange={setSelectedReps}
            repRecord={nextExerciseRecord}
            onWeightChange={(weight) =>
              queueWeightAdjustment(nextExercise, nextExerciseBaseId ?? '', weight)
            }
            onSetClick={(setNumber) => {
              const targetResult = nextExerciseResults.find((item) => item.setNumber === setNumber);
              if (!targetResult) return;
              setSetEditError(null);
              setSetEditTarget({
                id: targetResult.id,
                sessionExerciseId: targetResult.workoutSessionExerciseId,
                setNumber: targetResult.setNumber,
                status: isRecordMode(nextExercise.repMode) ? 'success' : targetResult.status,
                reps: String(targetResult.completedReps),
              });
            }}
          >
            <div className="utility-button-row">
              <button
                type="button"
                className="secondary-button"
                onClick={() => openTargetEditor(nextExercise, nextExerciseBaseId ?? '')}
              >
                Muuda sihti
              </button>
              {nextExerciseBaseId ? (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() =>
                    setNotesOpenExerciseId((current) => (current === nextExercise.id ? null : nextExercise.id))
                  }
                >
                  Märkmed
                </button>
              ) : null}
            </div>
            {weightEditTarget?.sessionExerciseId === nextExercise.id ? (
              <div className="inline-target-editor">
                <h4>Muuda sihti</h4>
                <label htmlFor="sessionTargetSets">
                  Seeriate arv
                  <input
                    id="sessionTargetSets"
                    type="number"
                    inputMode="numeric"
                    min="1"
                    value={weightEditTarget.targetSets}
                    onChange={(event) =>
                      updateTargetDraft((current) =>
                        current ? { ...current, targetSets: event.target.value } : current,
                      )
                    }
                  />
                </label>
                <label htmlFor="sessionRepMode">
                  Tüüp
                  <select
                    id="sessionRepMode"
                    value={weightEditTarget.repMode}
                    onChange={(event) =>
                      updateTargetDraft((current) =>
                        current ? { ...current, repMode: event.target.value as RepMode } : current,
                      )
                    }
                  >
                    <option value="range">Korduste vahemik + raskus</option>
                    <option value="fixed">Fikseeritud kordused + raskus</option>
                    <option value="duration-range">Ajavahemik</option>
                    <option value="duration-fixed">Fikseeritud aeg</option>
                    <option value="record">Rekord: max kordused + raskus</option>
                  </select>
                </label>
                {weightEditTarget.repMode !== 'record' ? (
                <label htmlFor="sessionTargetMin">
                  {weightEditTarget.repMode === 'fixed' || weightEditTarget.repMode === 'duration-fixed'
                    ? weightEditTarget.repMode === 'duration-fixed'
                      ? 'Kestus (min)'
                      : 'Kordused'
                    : weightEditTarget.repMode === 'duration-range'
                      ? 'Min kestus (min)'
                      : 'Min kordused'}
                  <input
                    id="sessionTargetMin"
                    type="number"
                    inputMode="numeric"
                    min="1"
                    value={weightEditTarget.targetRepsMin}
                    onChange={(event) =>
                      updateTargetDraft((current) =>
                        current ? { ...current, targetRepsMin: event.target.value } : current,
                      )
                    }
                  />
                </label>
                ) : null}
                {weightEditTarget.repMode === 'range' || weightEditTarget.repMode === 'duration-range' ? (
                  <label htmlFor="sessionTargetMax">
                    {weightEditTarget.repMode === 'duration-range' ? 'Max kestus (min)' : 'Max kordused'}
                    <input
                      id="sessionTargetMax"
                      type="number"
                      inputMode="numeric"
                      min="1"
                      value={weightEditTarget.targetRepsMax}
                      onChange={(event) =>
                        updateTargetDraft((current) =>
                          current ? { ...current, targetRepsMax: event.target.value } : current,
                        )
                      }
                    />
                  </label>
                ) : null}
                {!isDurationMode(weightEditTarget.repMode) ? (
                  <label htmlFor="sessionWeight">
                    Raskus (kg)
                    <input
                      id="sessionWeight"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      value={weightEditTarget.currentWeight}
                      onChange={(event) =>
                        updateTargetDraft((current) =>
                          current ? { ...current, currentWeight: event.target.value } : current,
                        )
                      }
                    />
                  </label>
                ) : null}
                <label htmlFor="sessionRestSeconds">
                  Puhkeaeg seeriate vahel (sek)
                  <input
                    id="sessionRestSeconds"
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={weightEditTarget.restSeconds}
                    onChange={(event) =>
                      updateTargetDraft((current) =>
                        current ? { ...current, restSeconds: event.target.value } : current,
                      )
                    }
                  />
                </label>
                <p className="muted note-copy">
                  Muudatus rakendub kohe käimasolevale harjutusele ja salvestatakse ka järgmise korra sihiks.
                </p>
                {targetEditError ? <p className="form-error" role="alert">{targetEditError}</p> : null}
                <div className="button-row">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => {
                      setTargetEditError(null);
                      setWeightEditTarget(null);
                    }}
                  >
                    Loobu
                  </button>
                  <button
                    type="button"
                    className="primary-button"
                    onClick={async () => {
                      const target = (sessionExercises ?? []).find(
                        (item) => item.id === weightEditTarget.sessionExerciseId,
                      );
                      if (!target) {
                        return;
                      }

                      const hasMax =
                        weightEditTarget.repMode === 'range' || weightEditTarget.repMode === 'duration-range';
                      const hasWeight = !isDurationMode(weightEditTarget.repMode);
                      const hasMin = weightEditTarget.repMode !== 'record';
                      const visibleValues = [
                        weightEditTarget.targetSets,
                        ...(hasMin ? [weightEditTarget.targetRepsMin] : []),
                        ...(hasMax ? [weightEditTarget.targetRepsMax] : []),
                        ...(hasWeight ? [weightEditTarget.currentWeight] : []),
                        weightEditTarget.restSeconds,
                      ];
                      if (visibleValues.some((value) => value.trim() === '')) {
                        setTargetEditError('Täida kõik väljad.');
                        return;
                      }

                      const parsedTargetSets = Number(weightEditTarget.targetSets);
                      const parsedMin = hasMin
                        ? Number(weightEditTarget.targetRepsMin)
                        : Math.max(1, Number(weightEditTarget.targetRepsMin) || 1);
                      const parsedMax = hasMax ? Number(weightEditTarget.targetRepsMax) : parsedMin;
                      const parsedWeight = hasWeight ? Number(weightEditTarget.currentWeight) : 0;
                      const parsedRestSeconds = Number(weightEditTarget.restSeconds);
                      const completedSetCount = nextExerciseResults.length;
                      const minimumSets = Math.max(completedSetCount, 1);

                      if (
                        !Number.isFinite(parsedTargetSets) ||
                        !Number.isFinite(parsedMin) ||
                        !Number.isFinite(parsedMax) ||
                        !Number.isFinite(parsedWeight) ||
                        !Number.isFinite(parsedRestSeconds)
                      ) {
                        setTargetEditError('Sisesta kõigisse väljadesse number.');
                        return;
                      }
                      if (parsedTargetSets < minimumSets) {
                        setTargetEditError(`Seeriate arv peab olema vähemalt ${minimumSets}.`);
                        return;
                      }
                      if (parsedMin < 1) {
                        setTargetEditError(
                          isDurationMode(weightEditTarget.repMode)
                            ? 'Kestus peab olema vähemalt 1 min.'
                            : 'Kordusi peab olema vähemalt 1.',
                        );
                        return;
                      }
                      if (parsedMax < parsedMin) {
                        setTargetEditError('Maksimum ei tohi olla väiksem kui miinimum.');
                        return;
                      }
                      if (parsedWeight < 0 || parsedRestSeconds < 0) {
                        setTargetEditError('Raskus ja puhkeaeg ei tohi olla negatiivsed.');
                        return;
                      }

                      await updateSessionExerciseTarget({
                        sessionExercise: target,
                        exerciseId: weightEditTarget.exerciseId,
                        targetSets: parsedTargetSets,
                        repMode: weightEditTarget.repMode,
                        targetRepsMin: parsedMin,
                        targetRepsMax: parsedMax,
                        currentWeight: parsedWeight,
                        restSeconds: parsedRestSeconds,
                      });
                      setTargetEditError(null);
                      setWeightEditTarget(null);
                    }}
                  >
                    Salvesta siht
                  </button>
                </div>
              </div>
            ) : null}
            {setEditTarget?.sessionExerciseId === nextExercise.id ? (
              <div className="inline-set-editor">
                <h4>{`Muuda seeriat ${setEditTarget.setNumber}`}</h4>
                {!isRecordMode(nextExercise.repMode) ? (
                <div className="button-row">
                  <button
                    type="button"
                    className={setEditTarget.status === 'success' ? 'success-button' : 'secondary-button'}
                    onClick={() =>
                      setSetEditTarget((current) =>
                        current
                          ? {
                              ...current,
                              status: 'success',
                              reps: String(
                                getSuccessValue(
                                  nextExercise.repMode,
                                  nextExercise.targetRepsMin,
                                  nextExercise.targetRepsMax,
                                ),
                              ),
                            }
                          : current,
                      )
                    }
                  >
                    Tehtud
                  </button>
                  <button
                    type="button"
                    className={setEditTarget.status === 'failed' ? 'warning-button' : 'secondary-button'}
                    onClick={() =>
                      setSetEditTarget((current) =>
                        current ? { ...current, status: 'failed', reps: current.reps || '' } : current,
                      )
                    }
                  >
                    Ei tulnud täis
                  </button>
                </div>
                ) : null}
                {setEditTarget.status === 'failed' || isRecordMode(nextExercise.repMode) ? (
                  <label htmlFor="editCompletedReps">
                    {isDurationMode(nextExercise.repMode)
                      ? 'Tegelik kestus (min)'
                      : isRecordMode(nextExercise.repMode)
                        ? 'Kordused'
                        : 'Tegelikud kordused'}
                    <input
                      id="editCompletedReps"
                      type="number"
                      inputMode="numeric"
                      value={setEditTarget.reps}
                      onChange={(event) => {
                        setSetEditError(null);
                        setSetEditTarget((current) =>
                          current ? { ...current, reps: event.target.value } : current,
                        );
                      }}
                    />
                  </label>
                ) : null}
                {setEditError && (setEditTarget.status === 'failed' || isRecordMode(nextExercise.repMode)) ? <p className="form-error" role="alert">{setEditError}</p> : null}
                <div className="button-row">
                  <button
                    type="button"
                    className="ghost-button"
                    onClick={async () => {
                      if (!window.confirm(`Kustutada seeria ${setEditTarget.setNumber}? Seda ei saa tagasi võtta.`)) {
                        return;
                      }
                      await undoSetResult(setEditTarget.id);
                      setLastSavedSet((current) => (current?.id === setEditTarget.id ? null : current));
                      setSetEditError(null);
                      setSetEditTarget(null);
                    }}
                  >
                    Kustuta seeria
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => {
                      setSetEditError(null);
                      setSetEditTarget(null);
                    }}
                  >
                    Loobu
                  </button>
                  <button
                    type="button"
                    className="primary-button"
                    onClick={async () => {
                      let completedReps = getSuccessValue(
                        nextExercise.repMode,
                        nextExercise.targetRepsMin,
                        nextExercise.targetRepsMax,
                      );
                      if (setEditTarget.status === 'failed' || isRecordMode(nextExercise.repMode)) {
                        const repsText = setEditTarget.reps.trim();
                        const parsedReps = Number(repsText);
                        if (!repsText || !Number.isFinite(parsedReps) || parsedReps < 0) {
                          setSetEditError('Sisesta kehtiv tegelik tulemus.');
                          return;
                        }
                        completedReps = parsedReps;
                      }

                      await updateSetResult(setEditTarget.id, {
                        status: setEditTarget.status,
                        completedReps,
                      });
                      setSetEditError(null);
                      setSetEditTarget(null);
                    }}
                  >
                    Salvesta muudatus
                  </button>
                </div>
              </div>
            ) : null}
            {failureTarget?.sessionExerciseId === nextExercise.id ? (
              <div className="inline-failure-form quick-failure-form">
                <label htmlFor="completedReps">
                  {failureExercise && isDurationMode(failureExercise.repMode)
                    ? 'Tegelik kestus (min)'
                    : 'Tegelikud kordused'}
                  <input
                    ref={failureRepsInputRef}
                    id="completedReps"
                    type="number"
                    inputMode="numeric"
                    value={failureTarget.reps}
                    onChange={(event) => {
                      setFailureFormError(null);
                      setFailureTarget((current) => (current ? { ...current, reps: event.target.value } : current));
                    }}
                  />
                </label>
                {failureFormError ? <p className="form-error" role="alert">{failureFormError}</p> : null}
                <div className="button-row">
                  <button type="button" className="secondary-button" onClick={() => {
                    setFailureTarget(null);
                    setFailureFormError(null);
                  }}>
                    Loobu
                  </button>
                  <button
                    type="button"
                    className="primary-button"
                    onClick={async () => {
                      const target = (sessionExercises ?? []).find((item) => item.id === failureTarget.sessionExerciseId);
                      if (!target) {
                        return;
                      }

                      const repsText = failureTarget.reps.trim();
                      const completedReps = Number(repsText);
                      if (!repsText || !Number.isFinite(completedReps) || completedReps < 0) {
                        setFailureFormError('Sisesta kehtiv tegelik tulemus.');
                        return;
                      }

                      await handleSetSave(
                        target,
                        failureTarget.setNumber,
                        'failed',
                        completedReps,
                      );
                      setFailureTarget(null);
                      setFailureFormError(null);
                    }}
                  >
                    Salvesta seeria
                  </button>
                </div>
              </div>
            ) : null}
            {notesOpenExerciseId === nextExercise.id && nextExerciseBaseId ? (
              <div className="inline-notes-panel">
                <h4>Sama harjutuse märkmed ja muudatused</h4>
                <label htmlFor="exerciseNote">
                  Lisa märkus
                  <textarea
                    id="exerciseNote"
                    value={noteDraft}
                    onChange={(event) => setNoteDraft(event.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="primary-button"
                  onClick={async () => {
                    await addExerciseNote({
                      exerciseId: nextExerciseBaseId,
                      sessionExerciseId: nextExercise.id,
                      noteText: noteDraft,
                    });
                    setNoteDraft('');
                  }}
                >
                  Salvesta märkus
                </button>
                <ul className="stack-list">
                  {activeExerciseEvents.length === 0 ? (
                    <li className="empty-card">Selle harjutuse kohta veel märkmeid ega muudatusi ei ole.</li>
                  ) : (
                    activeExerciseEvents.map((item) => (
                      <li
                        key={item.id}
                        className={`list-card exercise-event-card event-${item.type} event-${item.actor}`}
                      >
                        <strong>{new Date(item.createdAt).toLocaleString('et-EE')}</strong>
                        <span>{item.actor === 'automation' ? 'Automaatika' : 'Kasutaja'}</span>
                        <span>{formatExerciseEventDescription(item)}</span>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            ) : null}
            <HoldToConfirmButton
              className="ghost-button"
              label="Katkesta treening"
              hint="Hoia all katkestamiseks"
              onConfirm={async () => {
                if (!activeSession) {
                  return;
                }
                await cancelWorkout(activeSession.id);
              }}
            />
            </ActiveExerciseCard>
          </div>

          <aside className="workout-secondary-column" aria-label="Treeningu ülevaade">
            {progress.totalExercises > 0 ? (
              <div className="panel progress-panel compact-panel">
                <div className="config-head">
                  <strong>{`Tehtud ${progress.completedExercises} / ${progress.totalExercises}`}</strong>
                  <span>{`Jäänud ${progress.remainingExercises}`}</span>
                </div>
                <div className="progress-track" aria-hidden="true">
                  <div className="progress-fill" style={{ width: `${progress.progressPercent}%` }} />
                </div>
              </div>
            ) : null}
            {upcomingExercises.length > 0 ? (
              <div className="panel upcoming-panel">
              <p className="eyebrow">Tulemas</p>
              <ul className="stack-list">
                {upcomingExercises.map((item) => (
                  <li
                    key={item.id}
                    className="list-card swipe-card"
                    data-testid={`upcoming-row-${item.id}`}
                    onPointerDown={(event) => {
                      swipeStartX.current[item.id] = event.clientX;
                    }}
                    onPointerUp={(event) => {
                      const startX = swipeStartX.current[item.id];
                      if (startX - event.clientX > 60) {
                        void moveSessionExerciseToNext(item.id, sessionExercises ?? [], setResults ?? []);
                      }
                      delete swipeStartX.current[item.id];
                    }}
                    onTouchStart={(event) => {
                      swipeStartX.current[item.id] = event.changedTouches[0]?.clientX ?? 0;
                    }}
                    onTouchEnd={(event) => {
                      const startX = swipeStartX.current[item.id];
                      const endX = event.changedTouches[0]?.clientX ?? startX;
                      if (startX - endX > 60) {
                        void moveSessionExerciseToNext(item.id, sessionExercises ?? [], setResults ?? []);
                      }
                      delete swipeStartX.current[item.id];
                    }}
                  >
                    <strong>{item.exerciseName}</strong>
                    <span>
                      Masin #{item.machineNumber || '-'} · {item.targetSets} x{' '}
                      {formatTarget(item.repMode, item.targetRepsMin, item.targetRepsMax, item.currentWeight)}
                    </span>
                    <span className="swipe-hint">Tõmba vasakule, et teha järgmisena</span>
                    <button
                      type="button"
                      className="secondary-button"
                      aria-label={`Tee ${item.exerciseName} järgmisena`}
                      onClick={() => void moveSessionExerciseToNext(item.id, sessionExercises ?? [], setResults ?? [])}
                    >
                      Tee järgmisena
                    </button>
                  </li>
                ))}
              </ul>
              </div>
            ) : null}
            {(setResults?.length ?? 0) > 0 ? (
              <div className="panel finish-early-panel compact-panel">
                <p className="eyebrow">Lõpeta varem</p>
                <p className="muted">
                  Tehtud seeriad jäävad ajalukku ja lõpuni tehtud harjutused lähevad progressiooni.
                </p>
                <HoldToConfirmButton
                  className="secondary-button"
                  label="Lõpeta treening"
                  hint="Hoia all lõpetamiseks"
                  onConfirm={finishWorkout}
                />
              </div>
            ) : null}
          </aside>
        </div>
      ) : null}

      {activeSession && !nextExercise && progress.totalExercises > 0 ? (
        <div className="panel progress-panel compact-panel">
          <div className="config-head">
            <strong>{`Tehtud ${progress.completedExercises} / ${progress.totalExercises}`}</strong>
            <span>{`Jäänud ${progress.remainingExercises}`}</span>
          </div>
          <div className="progress-track" aria-hidden="true">
            <div className="progress-fill" style={{ width: `${progress.progressPercent}%` }} />
          </div>
        </div>
      ) : null}

      {activeSession && nextExercise ? (
        <SetActionBar
          onFailed={() => {
            setFailureFormError(null);
            setFailureTarget({ sessionExerciseId: nextExercise.id, setNumber: nextSetNumber, reps: '' });
          }}
          onSuccess={(completedReps) =>
            void handleSetSave(
              nextExercise,
              nextSetNumber,
              'success',
              completedReps ?? selectedReps ?? defaultRepsFor(nextExercise, nextExerciseRecord),
            )
          }
          allowFailure={!isRecordMode(nextExercise.repMode)}
          successReps={
            nextExercise.repMode === 'range'
              ? Array.from(
                  { length: nextExercise.targetRepsMax - nextExercise.targetRepsMin + 1 },
                  (_, index) => nextExercise.targetRepsMin + index,
                )
              : undefined
          }
        />
      ) : null}

      {activeSession && !nextExercise && sessionCompletionKind === 'completed' && completedSummary.length === 0 ? (
        <div className="panel">
          <h3>Treening valmis</h3>
          <p className="muted">Kõik seeriad said kirja. Genereeri järgmised sihid.</p>
          <HoldToConfirmButton
            className="primary-button"
            label="Lõpeta treening"
            hint="Hoia all lõpetamiseks"
            onConfirm={async () => {
              if (sessionCompletionKind !== 'completed') {
                return;
              }

              await finishWorkout();
            }}
          />
        </div>
      ) : null}

      {activeSession && !nextExercise && sessionCompletionKind === 'partial' && completedSummary.length === 0 ? (
        <div className="panel">
          <h3>Treening jäi poolikuks</h3>
          <p className="muted">Kõik planeeritud seeriad ei ole korrektselt kirjas.</p>
          <button
            type="button"
            className="warning-button"
            onClick={async () => {
              if (sessionCompletionKind !== 'partial') {
                return;
              }

              await completeSessionPartially(activeSession.id);
            }}
          >
            Lõpeta poolikuna
          </button>
        </div>
      ) : null}

    </section>
  );
}
