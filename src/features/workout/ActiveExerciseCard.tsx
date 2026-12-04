import type { RepMode, SetResultRecord, WorkoutSessionExerciseRecord } from '../../db/types';
import { formatRepRecord, isNewRepRecord, type RepRecordSummary } from '../../domain/repRecord';
import { formatTarget, isDurationMode, isRecordMode } from '../../domain/targetMode';
import {
  clampRepValue,
  getProgressionRecommendationCopy,
  getRepStepperPresentation,
} from './workoutPresentation';

type SetState = 'pending' | 'success' | 'failed';

type ActiveExerciseCardProps = {
  exercise: WorkoutSessionExerciseRecord;
  setNumber: number;
  setStates: SetState[];
  setResults?: SetResultRecord[];
  selectedReps: number;
  onWeightChange: (weight: number) => void;
  onRepsChange: (reps: number) => void;
  onSetClick?: (setNumber: number) => void;
  afterTarget?: React.ReactNode;
  /** Record before today's workout; only used for record-mode exercises. */
  repRecord?: RepRecordSummary;
  children?: React.ReactNode;
};

function isFixedMode(repMode: RepMode) {
  return repMode === 'fixed' || repMode === 'duration-fixed';
}

export function ActiveExerciseCard({
  exercise,
  setNumber,
  setStates,
  setResults = [],
  selectedReps,
  onWeightChange,
  onRepsChange,
  onSetClick,
  afterTarget,
  repRecord,
  children,
}: ActiveExerciseCardProps) {
  const repStepper = getRepStepperPresentation(
    exercise.repMode,
    exercise.targetRepsMin,
    exercise.targetRepsMax,
  );
  const fixedReps = isFixedMode(exercise.repMode);
  const durationMode = isDurationMode(exercise.repMode);
  const repetitionRangeMode = exercise.repMode === 'range';
  const recordMode = isRecordMode(exercise.repMode);
  const resultsBySet = new Map(setResults.map((result) => [result.setNumber, result]));
  const unit = durationMode ? 'min' : 'kordust';
  const previousRecord = repRecord?.atWeight ?? null;
  const recordSetIds = new Set<string>();
  let runningBest = previousRecord?.reps ?? 0;
  for (const result of [...setResults].sort((left, right) => left.setNumber - right.setNumber)) {
    if (result.completedReps > runningBest) {
      recordSetIds.add(result.id);
      runningBest = result.completedReps;
    }
  }
  const todayBest = setResults.reduce((best, result) => Math.max(best, result.completedReps), 0);

  return (
    <article className="workout-card active-exercise-card" data-testid="active-workout-card">
      <div className="active-workout-header" data-testid="active-workout-header">
        <div>
          <p className="eyebrow">Käsil</p>
          <h3>{exercise.exerciseName}</h3>
        </div>
        <span className="machine-pill">Masin #{exercise.machineNumber || '-'}</span>
      </div>

      <div className="active-target-line" data-testid="active-target-line">
        <strong>
          {exercise.targetSets} x {formatTarget(exercise.repMode, exercise.targetRepsMin, exercise.targetRepsMax, exercise.currentWeight)}
        </strong>
        <span>Seeria {setNumber} / {exercise.targetSets}</span>
      </div>

      {recordMode ? (
        <div className="rep-record-panel" data-testid="rep-record-panel">
          {previousRecord ? (
            <p>
              <span className="active-control-label">Senine rekord</span>{' '}
              <strong>{formatRepRecord(previousRecord)}</strong>
            </p>
          ) : repRecord?.best ? (
            <p>
              Selle raskusega rekordit veel pole. Parim: <strong>{formatRepRecord(repRecord.best)}</strong>
            </p>
          ) : (
            <p>Rekordit veel pole. Tänane parim seeria saab esimeseks rekordiks.</p>
          )}
          {todayBest > 0 ? (
            <p className={isNewRepRecord(todayBest, previousRecord) ? 'rep-record-new' : undefined}>
              {`Tänane parim: ${todayBest} kordust`}
              {isNewRepRecord(todayBest, previousRecord) ? ' · uus rekord! 🏆' : ''}
            </p>
          ) : null}
        </div>
      ) : null}

      {afterTarget}

      <div className="active-control-grid" data-testid="active-control-grid">
        {!durationMode ? (
          <div className="active-control-group">
            <span className="active-control-label">Raskus</span>
            <div className="stepper-control" aria-label="Raskuse valik">
              <button
                type="button"
                className="secondary-button stepper-button"
                aria-label="Vähenda raskust"
                onClick={() => onWeightChange(Math.max(0, exercise.currentWeight - exercise.weightStep))}
              >
                −
              </button>
              <strong>{exercise.currentWeight} kg</strong>
              <button
                type="button"
                className="secondary-button stepper-button"
                aria-label="Suurenda raskust"
                onClick={() => onWeightChange(exercise.currentWeight + exercise.weightStep)}
              >
                +
              </button>
            </div>
          </div>
        ) : null}

        {!repetitionRangeMode ? (
          <div className="active-control-group">
            <span className="active-control-label">{durationMode ? 'Kestus' : 'Kordused'}</span>
            <div
              className={`stepper-control${fixedReps ? ' stepper-control-fixed' : ''}`}
              aria-label={durationMode ? 'Kestuse valik' : 'Korduste valik'}
            >
              {!fixedReps ? (
                <button
                  type="button"
                  className="secondary-button stepper-button"
                  aria-label={durationMode ? 'Vähenda kestust' : 'Vähenda kordusi'}
                  onClick={() => onRepsChange(clampRepValue(selectedReps - repStepper.step, repStepper.minimum, repStepper.maximum))}
                >
                  −
                </button>
              ) : null}
              {recordMode ? (
                <input
                  className="stepper-input"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  aria-label="Kordused"
                  value={selectedReps}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    onRepsChange(Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0);
                  }}
                  onFocus={(event) => event.target.select()}
                />
              ) : (
                <strong>{fixedReps ? repStepper.targetValue : selectedReps}</strong>
              )}
              {!fixedReps ? (
                <button
                  type="button"
                  className="secondary-button stepper-button"
                  aria-label={durationMode ? 'Suurenda kestust' : 'Suurenda kordusi'}
                  onClick={() => onRepsChange(clampRepValue(selectedReps + repStepper.step, repStepper.minimum, repStepper.maximum))}
                >
                  +
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      <div className="set-status-list" aria-label="Seeriate seis">
        {setStates.map((state, index) => {
          const number = index + 1;
          const result = resultsBySet.get(number);
          const value = result?.completedReps ?? (recordMode ? null : repStepper.targetValue);
          const status = state === 'success' ? '✓ tehtud' : state === 'failed' ? '✕ puudu' : number === setNumber ? 'sinu kord' : 'ootel';
          const recordBadge = recordMode && result && recordSetIds.has(result.id) ? ' · 🏆 rekord' : '';
          const label = value == null ? `Seeria ${number} · ${status}` : `Seeria ${number} · ${value} ${unit} · ${status}${recordBadge}`;

          return (
            <button
              type="button"
              key={`${exercise.id}-set-status-${number}`}
              data-testid={`set-dot-${number}`}
              className={`set-status-row set-status-${state} set-dot set-dot-${state}${state === 'pending' && number === setNumber ? ' set-status-current' : ''}`}
              aria-label={`Seeria ${number}: ${state}`}
              disabled={state === 'pending'}
              onClick={() => onSetClick?.(number)}
            >
              {label}
            </button>
          );
        })}
      </div>
      <p className="progression-copy">
        {getProgressionRecommendationCopy(exercise)}
      </p>
      {children}
    </article>
  );
}
