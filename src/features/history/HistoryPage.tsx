import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { db } from '../../db/appDb';
import { HoldToConfirmButton } from '../../components/HoldToConfirmButton';
import { correctHistoricalSetResult, deleteWorkoutSession } from '../../db/progressionRecompute';
import type { SetResultRecord } from '../../db/types';
import { deriveExercisePerformance } from '../../domain/exercisePerformance';
import { groupByPeriod } from '../../domain/historyPeriods';
import type { VolumePeriod } from '../../domain/strengthStats';
import { formatResultValue, formatTarget } from '../../domain/targetMode';
import { HistorySetEditor } from './HistorySetEditor';

function isHistoryExerciseComplete(item: {
  targetSets: number;
}, results: Array<{ status: 'success' | 'failed'; completedReps: number }>) {
  if (results.length !== item.targetSets) {
    return false;
  }

  return results.every((result) => result.status === 'success');
}

function isHistoryExerciseFailed(results: Array<{ status: 'success' | 'failed'; completedReps: number }>) {
  return results.some((result) => result.status === 'failed');
}

export function HistoryPage() {
  const sessions = useLiveQuery(() => db.sessions.orderBy('performedAt').reverse().toArray(), []);
  const workoutDays = useLiveQuery(() => db.workoutDays.toArray(), []);
  const exercises = useLiveQuery(() => db.exercises.toArray(), []);
  const sessionExercises = useLiveQuery(() => db.sessionExercises.toArray(), []);
  const setResults = useLiveQuery(() => db.setResults.toArray(), []);
  const [searchParams] = useSearchParams();
  const exerciseId = searchParams.get('exerciseId');
  const selectedExercise = useLiveQuery(async () => {
    if (!exerciseId) return null;
    return (await db.exercises.get(exerciseId)) ?? null;
  }, [exerciseId]);
  const [exerciseFilter, setExerciseFilter] = useState('');
  const [editingSessionExerciseId, setEditingSessionExerciseId] = useState<string | null>(null);
  const [groupPeriod, setGroupPeriod] = useState<VolumePeriod>('week');

  useEffect(() => {
    setExerciseFilter(exerciseId && selectedExercise ? selectedExercise.name : '');
  }, [exerciseId, selectedExercise]);

  const resolvedPerformanceExerciseId = useMemo(() => {
    if (exerciseId) return selectedExercise ? exerciseId : null;
    const normalizedFilter = exerciseFilter.trim().toLocaleLowerCase();
    if (!normalizedFilter) return null;
    const exactMatches = (exercises ?? []).filter((exercise) => exercise.name.trim().toLocaleLowerCase() === normalizedFilter);
    return exactMatches.length === 1 ? exactMatches[0].id : null;
  }, [exerciseId, selectedExercise, exerciseFilter, exercises]);

  const items = useMemo(() => {
    const resultsByExercise = new Map<string, SetResultRecord[]>();
    for (const result of setResults ?? []) {
      const list = resultsByExercise.get(result.workoutSessionExerciseId) ?? [];
      list.push(result);
      resultsByExercise.set(result.workoutSessionExerciseId, list);
    }

    return (sessions ?? []).map((session) => {
      const exercises = (sessionExercises ?? [])
        .filter((item) => item.workoutSessionId === session.id)
        .filter((item) => {
          if (exerciseId) return item.exerciseId === exerciseId;
          if (resolvedPerformanceExerciseId) return item.exerciseId === resolvedPerformanceExerciseId;
          return exerciseFilter.trim()
            ? item.exerciseName.toLowerCase().includes(exerciseFilter.toLowerCase())
            : true;
        })
        .sort(
          (left, right) =>
            (left.performedOrder ?? left.orderIndex) - (right.performedOrder ?? right.orderIndex),
        )
        .map((item) => {
          const rawResults = resultsByExercise.get(item.id) ?? [];
          const isComplete = isHistoryExerciseComplete(item, rawResults);

          return {
            ...item,
            isComplete,
            isFailed: isHistoryExerciseFailed(rawResults),
            results: rawResults,
            reps: rawResults
              .map((value) => formatResultValue(item.repMode, value.completedReps))
              .join(' / '),
          };
        });

      return {
        session,
        exercises,
        completedExercises: exercises.filter((item) => item.isComplete).length,
        workoutDayName: workoutDays?.find((day) => day.id === session.workoutDayId)?.name ?? 'Treeningpäev',
      };
    });
  }, [sessions, workoutDays, sessionExercises, setResults, exerciseFilter, exerciseId, resolvedPerformanceExerciseId]);

  const groups = useMemo(
    () => groupByPeriod(items, groupPeriod, (item) => item.session.performedAt),
    [items, groupPeriod],
  );
  const isFiltering = Boolean(exerciseId) || exerciseFilter.trim() !== '';

  const editingSessionExercise = useMemo(
    () => (sessionExercises ?? []).find((item) => item.id === editingSessionExerciseId) ?? null,
    [sessionExercises, editingSessionExerciseId],
  );
  const editingResults = useMemo(
    () => editingSessionExerciseId ? (setResults ?? []).filter((item) => item.workoutSessionExerciseId === editingSessionExerciseId) : [],
    [setResults, editingSessionExerciseId],
  );

  const performance = useMemo(() => {
    if (!resolvedPerformanceExerciseId || !sessions || !sessionExercises || !setResults) return null;
    return deriveExercisePerformance({
      exerciseId: resolvedPerformanceExerciseId,
      sessions,
      sessionExercises,
      setResults,
    });
  }, [resolvedPerformanceExerciseId, sessions, sessionExercises, setResults]);

  return (
    <section className="page history-page">
      <div className="section-header">
        <div>
          <p className="eyebrow">Minevik</p>
          <h2>Ajalugu</h2>
        </div>
      </div>
      <div className="panel search-panel compact-panel">
        <label>
          Filtreeri harjutuse järgi
          <input value={exerciseFilter} onChange={(event) => setExerciseFilter(event.target.value)} />
        </label>
      </div>
      {exerciseId && selectedExercise === null ? <p className="empty-card">Valitud harjutust ei leitud.</p> : null}
      {performance ? (
        <section className="panel compact-panel" data-testid="exercise-performance-summary" aria-label="Harjutuse rekordid">
          {performance.kind === 'repetition' ? (
            <>
              {performance.highestLoad ? <p>Parim raskus: {performance.highestLoad.value} kg</p> : null}
              {performance.bestRepsAtHighestLoad ? <p>Parim {performance.bestRepsAtHighestLoad.load} kg juures: {performance.bestRepsAtHighestLoad.value} kordust</p> : null}
            </>
          ) : (
            <p>Pikim kestus: {formatResultValue('duration-fixed', performance.longestDuration.value)}</p>
          )}
          <p>Edukaid tööseeriaid: {performance.successfulWorkSetCount}</p>
          <p>Treeninguid: {performance.completedSessionCount}</p>
        </section>
      ) : null}
      {items.length > 0 ? (
        <div className="history-toolbar">
          <span className="muted">Rühmita</span>
          <div className="segmented-control" role="group" aria-label="Rühmita ajalugu">
            {(['week', 'month'] as const).map((item) => (
              <button
                key={item}
                type="button"
                className={item === groupPeriod ? 'tab-chip active' : 'tab-chip'}
                aria-pressed={item === groupPeriod}
                onClick={() => setGroupPeriod(item)}
              >
                {item === 'week' ? 'Nädal' : 'Kuu'}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <div className="stack history-groups">
        {groups.map((group, groupIndex) => (
          <details
            key={`${groupPeriod}-${group.key}-${isFiltering ? 'all' : 'latest'}`}
            className="history-period"
            open={isFiltering || groupIndex === 0}
            data-testid={`history-period-${group.key}`}
          >
            <summary className="history-period-summary">
              <strong>{group.label}</strong>
              <span>{group.items.length === 1 ? '1 treening' : `${group.items.length} treeningut`}</span>
            </summary>
            <div className="stack history-list">
              {group.items.map(({ session, exercises, completedExercises, workoutDayName }) => (
                <details key={session.id} className="panel history-session compact-panel" data-testid={`history-session-${session.id}`}>
                  <summary className="history-summary">
                    <span className="history-date">{new Date(session.performedAt).toLocaleDateString('et-EE')}</span>
                    <strong>{workoutDayName}</strong>
                    <span className="history-summary-result">
                      {session.status === 'partial'
                        ? 'Pooleli lõpetatud'
                        : session.status === 'aborted'
                          ? 'Katkestatud'
                          : `${completedExercises}/${exercises.length} edukat`}
                    </span>
                  </summary>
                  <ul className="stack-list history-exercise-list">
                    {exercises.map((item) => (
                      <li
                        key={item.id}
                        className={item.isFailed ? 'list-card history-item-failed compact-list-card' : 'list-card compact-list-card'}
                        data-testid={`history-exercise-${item.id}`}
                      >
                        <strong>{item.exerciseName}</strong>
                        <span>
                          {item.targetSets} x{' '}
                          {formatTarget(item.repMode, item.targetRepsMin, item.targetRepsMax, item.currentWeight)}
                        </span>
                        <span>{item.reps || 'Seeriad puuduvad'}</span>
                        <span className={item.isComplete ? 'history-result-success' : item.isFailed ? 'history-result-failed' : 'history-result-pending'}>
                          {item.isComplete ? '✓ õnnestus' : item.isFailed ? '✕ jäi puudu' : '○ pooleli'}
                        </span>
                        {session.status === 'completed' && item.results.length > 0 ? (
                          <button type="button" className="secondary-button" onClick={() => setEditingSessionExerciseId(item.id)}>Muuda seeriaid</button>
                        ) : null}
                      </li>
                    ))}
                    {exercises.length === 0 ? <li className="empty-card">Filter ei andnud tulemusi.</li> : null}
                  </ul>
                  {session.status !== 'active' ? (
                    <div className="history-session-actions">
                      <HoldToConfirmButton
                        className="ghost-button"
                        label="Kustuta treening"
                        hint="Hoia all kustutamiseks"
                        onConfirm={() => deleteWorkoutSession(session.id)}
                      />
                    </div>
                  ) : null}
                </details>
              ))}
            </div>
          </details>
        ))}
        {items.length === 0 ? <section className="empty-card empty-state" aria-labelledby="history-empty-title"><h3 id="history-empty-title">Ajalugu veel puudub.</h3><p>Lõpetatud treeningud ilmuvad siia automaatselt.</p></section> : null}
      </div>
      {editingSessionExercise && editingResults.length > 0 ? (
        <HistorySetEditor
          sessionExercise={editingSessionExercise}
          results={editingResults}
          onClose={() => setEditingSessionExerciseId(null)}
          onSave={async (setResultId, changes) => {
            await correctHistoricalSetResult(setResultId, changes);
            setEditingSessionExerciseId(null);
          }}
        />
      ) : null}
    </section>
  );
}
