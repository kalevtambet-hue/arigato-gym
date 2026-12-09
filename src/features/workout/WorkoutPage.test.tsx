import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import styles from '../../styles.css?raw';
import { db } from '../../db/appDb';
import { createId } from '../../lib/id';
import { WorkoutPage } from './WorkoutPage';

vi.mock('../../components/holdToConfirmConfig', () => ({ HOLD_TO_CONFIRM_MS: 20 }));

const restChime = vi.hoisted(() => ({ playRestChime: vi.fn(), unlockAudio: vi.fn() }));
vi.mock('../../lib/restChime', () => restChime);

/**
 * Long-presses a hold-to-confirm button until its action fires and the button
 * goes away. Presses again if a re-render replaced the button mid-hold.
 */
async function holdToConfirm(name: string) {
  await screen.findByRole('button', { name });
  await waitFor(
    () => {
      const button = screen.queryByRole('button', { name });
      if (button) {
        fireEvent.pointerDown(button, { button: 0, pointerId: 1 });
        throw new Error(`Still holding "${name}"`);
      }
    },
    { timeout: 3000 },
  );
}

function nowIso() {
  return new Date().toISOString();
}

async function seedActiveWorkoutWithSavedSet({ savedSets = 1 }: { savedSets?: number } = {}) {
  const timestamp = nowIso();
  const dayId = createId('day');
  const exerciseId = createId('exercise');
  const dayExerciseId = createId('day-exercise');
  const sessionId = createId('session');
  const sessionExerciseId = createId('session-exercise');
  await db.workoutDays.add({ id: dayId, name: 'Päev 1', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp });
  await db.exercises.add({ id: exerciseId, name: 'Chest Press', machineNumber: '12', notes: '', createdAt: timestamp, updatedAt: timestamp });
  await db.dayExercises.add({ id: dayExerciseId, workoutDayId: dayId, exerciseId, sortOrder: 0, targetSets: 3, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 60, weightStep: 5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp });
  await db.sessions.add({ id: sessionId, workoutDayId: dayId, performedAt: timestamp, status: 'active', createdAt: timestamp, updatedAt: timestamp });
  await db.sessionExercises.add({ id: sessionExerciseId, workoutSessionId: sessionId, dayExerciseId, exerciseId, exerciseName: 'Chest Press', machineNumber: '12', targetSets: 3, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 60, weightStep: 5, orderIndex: 0 });
  for (let setNumber = 1; setNumber <= savedSets; setNumber += 1) {
    await db.setResults.add({ id: `${sessionExerciseId}-${setNumber}`, workoutSessionExerciseId: sessionExerciseId, setNumber, status: 'failed', completedReps: 8, usedWeight: 60 });
  }
  return { dayExerciseId, sessionExerciseId };
}

async function openSetEditor() {
  let editor: HTMLElement | null = null;
  await waitFor(async () => {
    fireEvent.click(await screen.findByTestId('set-dot-1'));
    editor = screen.getByText('Muuda seeriat 1');
  });
  return editor!.closest('.inline-set-editor') as HTMLElement;
}

describe('WorkoutPage', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await db.transaction(
      'rw',
      [db.exerciseEvents, db.setResults, db.sessionExercises, db.sessions, db.dayExercises, db.workoutDays, db.exercises],
      async () => {
        await db.exerciseEvents.clear();
        await db.setResults.clear();
        await db.sessionExercises.clear();
        await db.sessions.clear();
        await db.dayExercises.clear();
        await db.workoutDays.clear();
        await db.exercises.clear();
      },
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    cleanup();
  });

  it('shows workout progress with completed and remaining exercises', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');
    const firstSessionExerciseId = createId('session-exercise');
    const secondSessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: '',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessions.add({
      id: sessionId,
      workoutDayId: dayId,
      performedAt: timestamp,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessionExercises.bulkAdd([
      {
        id: firstSessionExerciseId,
        workoutSessionId: sessionId,
        dayExerciseId: createId('day-exercise'),
        exerciseName: 'Chest Press',
        machineNumber: '12',
        targetSets: 3,
        successesRequired: 1,
        repMode: 'range',
        targetRepsMin: 10,
        targetRepsMax: 15,
        currentWeight: 60,
        weightStep: 5,
        orderIndex: 0,
      },
      {
        id: secondSessionExerciseId,
        workoutSessionId: sessionId,
        dayExerciseId: createId('day-exercise'),
        exerciseName: 'Leg Press',
        machineNumber: '17',
        targetSets: 3,
        successesRequired: 1,
        repMode: 'range',
        targetRepsMin: 10,
        targetRepsMax: 15,
        currentWeight: 100,
        weightStep: 5,
        orderIndex: 1,
      },
    ]);

    await db.setResults.bulkAdd([
      {
        id: `${firstSessionExerciseId}-1`,
        workoutSessionExerciseId: firstSessionExerciseId,
        setNumber: 1,
        status: 'success',
        completedReps: 15,
        usedWeight: 60,
      },
      {
        id: `${firstSessionExerciseId}-2`,
        workoutSessionExerciseId: firstSessionExerciseId,
        setNumber: 2,
        status: 'success',
        completedReps: 15,
        usedWeight: 60,
      },
      {
        id: `${firstSessionExerciseId}-3`,
        workoutSessionExerciseId: firstSessionExerciseId,
        setNumber: 3,
        status: 'success',
        completedReps: 15,
        usedWeight: 60,
      },
    ]);

    render(<WorkoutPage />);

    expect(await screen.findByText('Tehtud 1 / 2')).toBeInTheDocument();
    expect(screen.getByText('Jäänud 1')).toBeInTheDocument();
  });

  it('saves the selected range repetitions when Tehtud is pressed', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');
    await db.workoutDays.add({ id: dayId, name: 'Päev', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp });
    await db.sessions.add({ id: sessionId, workoutDayId: dayId, performedAt: timestamp, status: 'active', createdAt: timestamp, updatedAt: timestamp });
    await db.sessionExercises.add({
      id: sessionExerciseId, workoutSessionId: sessionId, dayExerciseId: createId('day-exercise'), exerciseName: 'Leg Press', machineNumber: '7',
      targetSets: 3, successesRequired: 1, repMode: 'range', targetRepsMin: 8, targetRepsMax: 12, currentWeight: 50, weightStep: 5, orderIndex: 0,
    });

    const user = userEvent.setup();
    render(<WorkoutPage />);
    await user.click(await screen.findByRole('button', { name: '11' }));

    await waitFor(async () => {
      const result = await db.setResults.where('workoutSessionExerciseId').equals(sessionExerciseId).first();
      expect(result?.completedReps).toBe(11);
    });
  });

  async function seedRecordExercise({ active }: { active: boolean }) {
    const timestamp = nowIso();
    const dayId = createId('day');
    const exerciseId = createId('exercise');
    const dayExerciseId = createId('day-exercise');
    const pastSessionId = createId('session');
    const pastSessionExerciseId = createId('session-exercise');
    await db.workoutDays.add({ id: dayId, name: 'Rekordipäev', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp });
    await db.exercises.add({ id: exerciseId, name: 'Sangpomm', machineNumber: '', notes: '', createdAt: timestamp, updatedAt: timestamp });
    await db.dayExercises.add({ id: dayExerciseId, workoutDayId: dayId, exerciseId, sortOrder: 0, targetSets: 2, successesRequired: 1, repMode: 'record', targetRepsMin: 10, targetRepsMax: 10, currentWeight: 24, weightStep: 4, restSeconds: 0, createdAt: timestamp, updatedAt: timestamp });
    await db.sessions.add({ id: pastSessionId, workoutDayId: dayId, performedAt: '2026-11-01T10:00:00.000Z', status: 'completed', createdAt: timestamp, updatedAt: timestamp });
    await db.sessionExercises.add({ id: pastSessionExerciseId, workoutSessionId: pastSessionId, dayExerciseId, exerciseId, exerciseName: 'Sangpomm', machineNumber: '', targetSets: 2, successesRequired: 1, repMode: 'record', targetRepsMin: 10, targetRepsMax: 10, currentWeight: 24, weightStep: 4, orderIndex: 0 });
    await db.setResults.bulkAdd([
      { id: `${pastSessionExerciseId}-1`, workoutSessionExerciseId: pastSessionExerciseId, setNumber: 1, status: 'success', completedReps: 30, usedWeight: 24 },
      { id: `${pastSessionExerciseId}-2`, workoutSessionExerciseId: pastSessionExerciseId, setNumber: 2, status: 'success', completedReps: 34, usedWeight: 24 },
    ]);

    let sessionExerciseId: string | null = null;
    if (active) {
      const sessionId = createId('session');
      sessionExerciseId = createId('session-exercise');
      await db.sessions.add({ id: sessionId, workoutDayId: dayId, performedAt: timestamp, status: 'active', createdAt: timestamp, updatedAt: timestamp });
      await db.sessionExercises.add({ id: sessionExerciseId, workoutSessionId: sessionId, dayExerciseId, exerciseId, exerciseName: 'Sangpomm', machineNumber: '', targetSets: 2, successesRequired: 1, repMode: 'record', targetRepsMin: 10, targetRepsMax: 10, currentWeight: 24, weightStep: 4, orderIndex: 0 });
    }

    return { sessionExerciseId };
  }

  it('shows the previous record before a record exercise and in the day preview', async () => {
    await seedRecordExercise({ active: false });

    render(<WorkoutPage />);

    const preview = (await screen.findByText('Sangpomm')).closest('li') as HTMLElement;
    expect(within(preview).getByText('Rekord', { selector: '.target-type-badge' })).toBeInTheDocument();
    expect(within(preview).getByText('2 x max kordused · 24 kg')).toBeInTheDocument();
    expect(await within(preview).findByText('Rekord: 34 kordust · 24 kg')).toBeInTheDocument();
  });

  it('logs free repetitions for a record exercise and celebrates a new record', async () => {
    const { sessionExerciseId } = await seedRecordExercise({ active: true });
    const user = userEvent.setup();
    render(<WorkoutPage />);

    const panel = await screen.findByTestId('rep-record-panel');
    expect(await within(panel).findByText('34 kordust · 24 kg')).toBeInTheDocument();
    const actionBar = screen.getByTestId('sticky-action-bar');
    expect(within(actionBar).queryByRole('button', { name: 'Ei tulnud täis' })).not.toBeInTheDocument();

    const repsInput = screen.getByRole('spinbutton', { name: 'Kordused' });
    await waitFor(() => expect(repsInput).toHaveValue(34));
    await user.clear(repsInput);
    await user.type(repsInput, '38');
    await user.click(within(actionBar).getByRole('button', { name: 'Tehtud' }));

    await waitFor(async () => {
      const result = await db.setResults.where('workoutSessionExerciseId').equals(sessionExerciseId!).first();
      expect(result).toMatchObject({ status: 'success', completedReps: 38, usedWeight: 24 });
    });
    expect(await within(panel).findByText(/Tänane parim: 38 kordust · uus rekord!/)).toBeInTheDocument();
    expect(screen.getByTestId('set-dot-1')).toHaveTextContent('Seeria 1 · 38 kordust · ✓ tehtud · 🏆 rekord');
    expect(screen.getByTestId('set-dot-2')).toHaveTextContent('Seeria 2 · sinu kord');
  });

  it('keeps the record target unchanged when a record workout is finished', async () => {
    const { sessionExerciseId } = await seedRecordExercise({ active: true });
    await db.setResults.bulkAdd([
      { id: `${sessionExerciseId}-1`, workoutSessionExerciseId: sessionExerciseId!, setNumber: 1, status: 'success', completedReps: 36, usedWeight: 24 },
      { id: `${sessionExerciseId}-2`, workoutSessionExerciseId: sessionExerciseId!, setNumber: 2, status: 'success', completedReps: 31, usedWeight: 24 },
    ]);
    render(<WorkoutPage />);

    expect(await screen.findByText('Tehtud 1 / 1')).toBeInTheDocument();
    await holdToConfirm('Lõpeta treening');

    expect(await screen.findByText(/Tänane parim seeria: 36 kordust\. Uus rekord: 36 kordust!/)).toBeInTheDocument();
    const dayExercise = (await db.dayExercises.toArray())[0];
    expect(dayExercise).toMatchObject({ repMode: 'record', targetRepsMin: 10, currentWeight: 24 });
    expect(await db.exerciseEvents.count()).toBe(0);
  });

  it('moves to the next exercise after each set for a circuit workout', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');
    await db.workoutDays.add({ id: dayId, name: 'Ring', notes: '', circuitMode: true, sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp });
    await db.sessions.add({ id: sessionId, workoutDayId: dayId, performedAt: timestamp, status: 'active', createdAt: timestamp, updatedAt: timestamp });
    await db.sessionExercises.bulkAdd([
      { id: createId('session-exercise'), workoutSessionId: sessionId, dayExerciseId: createId('day-exercise'), exerciseName: 'Chest Press', machineNumber: '12', targetSets: 2, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 60, weightStep: 5, orderIndex: 0 },
      { id: createId('session-exercise'), workoutSessionId: sessionId, dayExerciseId: createId('day-exercise'), exerciseName: 'Leg Press', machineNumber: '17', targetSets: 2, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 100, weightStep: 5, orderIndex: 1 },
    ]);

    render(<WorkoutPage />);
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'Chest Press' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '15' }));

    expect(await screen.findByRole('heading', { name: 'Leg Press' })).toBeInTheDocument();
  });

  it('saves the chosen one-tap range repetitions after the active exercise weight changes', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');
    await db.workoutDays.add({ id: dayId, name: 'Päev', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp });
    await db.sessions.add({ id: sessionId, workoutDayId: dayId, performedAt: timestamp, status: 'active', createdAt: timestamp, updatedAt: timestamp });
    await db.sessionExercises.add({
      id: sessionExerciseId, workoutSessionId: sessionId, dayExerciseId: createId('day-exercise'), exerciseName: 'Leg Press', machineNumber: '7',
      targetSets: 3, successesRequired: 1, repMode: 'range', targetRepsMin: 8, targetRepsMax: 12, currentWeight: 50, weightStep: 5, orderIndex: 0,
    });

    const user = userEvent.setup();
    render(<WorkoutPage />);
    await user.click(await screen.findByRole('button', { name: 'Suurenda raskust' }));
    await waitFor(() => expect(screen.getByText('55 kg')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: '11' }));

    await waitFor(async () => {
      expect((await db.setResults.where('workoutSessionExerciseId').equals(sessionExerciseId).first())?.completedReps).toBe(11);
    });
  });

  it('applies rapid weight increases cumulatively and records each applied change once', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const exerciseId = createId('exercise');
    const dayExerciseId = createId('day-exercise');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');
    await db.workoutDays.add({ id: dayId, name: 'Päev', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp });
    await db.exercises.add({ id: exerciseId, name: 'Leg Press', machineNumber: '7', notes: '', createdAt: timestamp, updatedAt: timestamp });
    await db.dayExercises.add({
      id: dayExerciseId, workoutDayId: dayId, exerciseId, sortOrder: 0, targetSets: 3, successesRequired: 1,
      repMode: 'range', targetRepsMin: 8, targetRepsMax: 12, currentWeight: 50, weightStep: 5, restSeconds: 60, createdAt: timestamp, updatedAt: timestamp,
    });
    await db.sessions.add({ id: sessionId, workoutDayId: dayId, performedAt: timestamp, status: 'active', createdAt: timestamp, updatedAt: timestamp });
    await db.sessionExercises.add({
      id: sessionExerciseId, workoutSessionId: sessionId, dayExerciseId, exerciseName: 'Leg Press', machineNumber: '7',
      targetSets: 3, successesRequired: 1, repMode: 'range', targetRepsMin: 8, targetRepsMax: 12, currentWeight: 50, weightStep: 5, orderIndex: 0,
    });

    render(<WorkoutPage />);
    const increment = await screen.findByRole('button', { name: 'Suurenda raskust' });
    fireEvent.click(increment);
    fireEvent.click(increment);

    await waitFor(async () => {
      expect((await db.sessionExercises.get(sessionExerciseId))?.currentWeight).toBe(60);
    });
    const weightEvents = (await db.exerciseEvents.toArray()).filter((event) => event.field === 'currentWeight');
    expect(weightEvents).toHaveLength(2);
    expect(weightEvents.sort((left, right) => (left.fromValue ?? '').localeCompare(right.fromValue ?? '')).map((event) => [event.fromValue, event.toValue])).toEqual([
      ['50 kg', '55 kg'],
      ['55 kg', '60 kg'],
    ]);
  });

  it('allows partial completion when duplicate set numbers leave a planned set missing', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: '',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    await db.sessions.add({
      id: sessionId,
      workoutDayId: dayId,
      performedAt: timestamp,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    await db.sessionExercises.add({
      id: sessionExerciseId,
      workoutSessionId: sessionId,
      dayExerciseId: createId('day-exercise'),
      exerciseName: 'Chest Press',
      machineNumber: '12',
      targetSets: 3,
      successesRequired: 1,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      orderIndex: 0,
    });
    await db.setResults.bulkAdd([
      {
        id: `${sessionExerciseId}-1`,
        workoutSessionExerciseId: sessionExerciseId,
        setNumber: 1,
        status: 'success',
        completedReps: 15,
        usedWeight: 60,
      },
      {
        id: `${sessionExerciseId}-duplicate-1`,
        workoutSessionExerciseId: sessionExerciseId,
        setNumber: 1,
        status: 'success',
        completedReps: 15,
        usedWeight: 60,
      },
      {
        id: `${sessionExerciseId}-2`,
        workoutSessionExerciseId: sessionExerciseId,
        setNumber: 2,
        status: 'success',
        completedReps: 15,
        usedWeight: 60,
      },
    ]);

    render(<WorkoutPage />);
    const user = userEvent.setup();

    expect(await screen.findByText('Tehtud 1 / 1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lõpeta treening' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lõpeta poolikuna' }));

    await waitFor(async () => {
      expect((await db.sessions.get(sessionId))?.status).toBe('partial');
      expect(await db.setResults.count()).toBe(3);
    });
  });

  it('shows the selected day note and exercise preview before starting a workout', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const exerciseId = createId('exercise');
    const fixedExerciseId = createId('exercise');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: 'Õlale rahulik tempo',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.exercises.add({
      id: exerciseId,
      name: 'Chest Press',
      machineNumber: '12',
      notes: '',
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    await db.exercises.add({
      id: fixedExerciseId,
      name: 'Leg Press',
      machineNumber: '17',
      notes: '',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.dayExercises.bulkAdd([
      {
        id: createId('day-exercise'),
        workoutDayId: dayId,
        exerciseId,
        sortOrder: 0,
        targetSets: 3,
        successesRequired: 1,
        repMode: 'range',
        targetRepsMin: 10,
        targetRepsMax: 15,
        currentWeight: 60,
        weightStep: 5,
        restSeconds: 90,
        createdAt: timestamp,
        updatedAt: timestamp,
      },
      {
        id: createId('day-exercise'),
        workoutDayId: dayId,
        exerciseId: fixedExerciseId,
        sortOrder: 1,
        targetSets: 2,
        successesRequired: 1,
        repMode: 'fixed',
        targetRepsMin: 8,
        targetRepsMax: 8,
        currentWeight: 40,
        weightStep: 5,
        restSeconds: 90,
        createdAt: timestamp,
        updatedAt: timestamp,
      },
    ]);

    render(<WorkoutPage />);

    expect(await screen.findByText('Valitud päev')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Päev 1' })).toBeInTheDocument();
    expect(await screen.findByText('Õlale rahulik tempo')).toBeInTheDocument();
    expect(screen.getByText('Päeva harjutused')).toBeInTheDocument();
    expect(await screen.findByText('Chest Press')).toBeInTheDocument();
    expect(screen.getByText('Leg Press')).toBeInTheDocument();
    expect(screen.queryByText('Masin #12')).not.toBeInTheDocument();
    expect(screen.getByText('Vahemik')).toBeInTheDocument();
    expect(screen.getByText('Kindel')).toBeInTheDocument();
    expect(screen.getByText('3 x 10-15 x 60 kg')).toBeInTheDocument();
    expect(screen.getByText('2 x 8 x 40 kg')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Alusta treeningut' })).toBeInTheDocument();
  });

  it('keeps day management out of the pre-workout day picker', async () => {
    render(<WorkoutPage />);

    expect(await screen.findByText('Valitud päev')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Halda päevi' })).not.toBeInTheDocument();
  });

  it('creates starter workout days automatically for a new user', async () => {
    render(<WorkoutPage />);

    expect(await screen.findByText('Valitud päev')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Päev 1' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Päev 2' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Alusta treeningut' })).not.toBeInTheDocument();
  });

  it('selects and saves a duration-range value while hiding weight controls', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: '',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessions.add({
      id: sessionId,
      workoutDayId: dayId,
      performedAt: timestamp,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessionExercises.add({
      id: sessionExerciseId,
      workoutSessionId: sessionId,
      dayExerciseId: createId('day-exercise'),
      exerciseName: 'Ellips',
      machineNumber: '',
      targetSets: 1,
      successesRequired: 1,
      repMode: 'duration-range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 0,
      weightStep: 5,
      orderIndex: 0,
    });

    const user = userEvent.setup();
    render(<WorkoutPage />);

    expect(await screen.findByText((content) => content.includes('1') && content.includes('10-15 min'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Vähenda kestust' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Vähenda raskust' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Vähenda kestust' }));
    await user.click(screen.getByRole('button', { name: 'Tehtud' }));
    await waitFor(async () => {
      expect((await db.setResults.where('workoutSessionExerciseId').equals(sessionExerciseId).first())?.completedReps).toBe(14);
    });
  });

  it('shows failed set input inline inside the active workout card', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: '',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessions.add({
      id: sessionId,
      workoutDayId: dayId,
      performedAt: timestamp,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessionExercises.add({
      id: sessionExerciseId,
      workoutSessionId: sessionId,
      dayExerciseId: createId('day-exercise'),
      exerciseName: 'Chest Press',
      machineNumber: '12',
      targetSets: 3,
      successesRequired: 1,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      orderIndex: 0,
    });

    const scrollIntoView = vi.fn();
    Object.defineProperty(HTMLInputElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    });

    render(<WorkoutPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Ei tulnud täis' }));

    const workoutCard = screen.getByTestId('active-workout-card');
    const repsInput = screen.getByLabelText('Tegelikud kordused');
    expect(repsInput).toBeInTheDocument();
    expect(workoutCard).toContainElement(repsInput);
    expect(repsInput).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
    expect(screen.queryByText('Ebaõnnestunud seeria')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Salvesta seeria' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Sisesta kehtiv tegelik tulemus.');
    expect(await db.setResults.count()).toBe(0);
  });

  it('does not override successful and failed set-dot colors with the pending color', () => {
    expect(styles).not.toMatch(/\.set-dot\s*,\s*\.set-dot-pending\s*\{/);
  });

  it('shows set progress dots for pending, successful and failed sets', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: '',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessions.add({
      id: sessionId,
      workoutDayId: dayId,
      performedAt: timestamp,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessionExercises.add({
      id: sessionExerciseId,
      workoutSessionId: sessionId,
      dayExerciseId: createId('day-exercise'),
      exerciseName: 'Chest Press',
      machineNumber: '12',
      targetSets: 3,
      successesRequired: 1,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      orderIndex: 0,
    });

    render(<WorkoutPage />);
    const user = userEvent.setup();

    const getDots = () => screen.getAllByTestId(/^set-dot-/);

    expect(await screen.findByTestId('set-dot-1')).toHaveClass('set-dot-pending');
    expect(getDots()).toHaveLength(3);
    expect(screen.getByText('Seeria 1 · 15 kordust · sinu kord')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '15' }));
    await waitFor(() => {
      expect(screen.getByTestId('set-dot-1')).toHaveClass('set-dot-success');
    });
    expect(screen.getByTestId('set-dot-2')).toHaveClass('set-dot-pending');
    expect(screen.getByText('Seeria 1 · 15 kordust · ✓ tehtud')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ei tulnud täis' }));
    await user.type(screen.getByLabelText('Tegelikud kordused'), '8');
    await user.click(screen.getByRole('button', { name: 'Salvesta seeria' }));

    await waitFor(() => {
      expect(screen.getByTestId('set-dot-2')).toHaveClass('set-dot-failed');
    });
    expect(
      (await db.setResults.where('workoutSessionExerciseId').equals(sessionExerciseId).toArray()).find(
        (result) => result.setNumber === 2,
      )?.completedReps,
    ).toBe(8);
    expect(screen.getByTestId('set-dot-3')).toHaveClass('set-dot-pending');
    expect(screen.getByText('Seeria 2 · 8 kordust · ✕ puudu')).toBeInTheDocument();
  });

  it('prioritizes the main set actions and lets the user undo the latest set', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: '',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessions.add({
      id: sessionId,
      workoutDayId: dayId,
      performedAt: timestamp,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessionExercises.add({
      id: sessionExerciseId,
      workoutSessionId: sessionId,
      dayExerciseId: createId('day-exercise'),
      exerciseName: 'Chest Press',
      machineNumber: '12',
      targetSets: 3,
      successesRequired: 1,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      orderIndex: 0,
    });

    render(<WorkoutPage />);
    const user = userEvent.setup();

    const actionBar = await screen.findByTestId('sticky-action-bar');
    const actionButtons = within(actionBar)
      .getAllByRole('button')
      .map((button) => button.textContent?.trim())
      .filter(Boolean);

    expect(actionButtons).toEqual(['10', '11', '12', '13', '14', '15', 'Ei tulnud täis']);

    await user.click(screen.getByRole('button', { name: '15' }));

    expect(await screen.findByRole('button', { name: 'Võta tagasi' })).toBeInTheDocument();
    expect(await db.setResults.where('workoutSessionExerciseId').equals(sessionExerciseId).count()).toBe(1);

    await user.click(screen.getByRole('button', { name: 'Võta tagasi' }));

    await waitFor(async () => {
      expect(await db.setResults.where('workoutSessionExerciseId').equals(sessionExerciseId).count()).toBe(0);
    });
    expect(screen.getByTestId('set-dot-1')).toHaveClass('set-dot-pending');
  });

  it('keeps the latest final set undoable after advancing to the next exercise', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');
    const firstSessionExerciseId = createId('session-exercise');
    const secondSessionExerciseId = createId('session-exercise');
    await db.workoutDays.add({ id: dayId, name: 'Päev', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp });
    await db.sessions.add({ id: sessionId, workoutDayId: dayId, performedAt: timestamp, status: 'active', createdAt: timestamp, updatedAt: timestamp });
    await db.sessionExercises.bulkAdd([
      { id: firstSessionExerciseId, workoutSessionId: sessionId, dayExerciseId: createId('day-exercise'), exerciseName: 'Chest Press', machineNumber: '12', targetSets: 1, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 60, weightStep: 5, orderIndex: 0 },
      { id: secondSessionExerciseId, workoutSessionId: sessionId, dayExerciseId: createId('day-exercise'), exerciseName: 'Leg Press', machineNumber: '17', targetSets: 1, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 100, weightStep: 5, orderIndex: 1 },
    ]);

    render(<WorkoutPage />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '15' }));

    expect(await screen.findByRole('heading', { name: 'Leg Press' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Võta tagasi' }));

    await waitFor(async () => {
      expect(await db.setResults.where('workoutSessionExerciseId').equals(firstSessionExerciseId).count()).toBe(0);
    });
    expect(await screen.findByRole('heading', { name: 'Chest Press' })).toBeInTheDocument();
    expect(screen.getByTestId('set-dot-1')).toHaveClass('set-dot-pending');
  });

  it('keeps the latest final set undoable when it completes the workout', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');
    await db.workoutDays.add({ id: dayId, name: 'Päev', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp });
    await db.sessions.add({ id: sessionId, workoutDayId: dayId, performedAt: timestamp, status: 'active', createdAt: timestamp, updatedAt: timestamp });
    await db.sessionExercises.add({ id: sessionExerciseId, workoutSessionId: sessionId, dayExerciseId: createId('day-exercise'), exerciseName: 'Chest Press', machineNumber: '12', targetSets: 1, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 60, weightStep: 5, orderIndex: 0 });

    render(<WorkoutPage />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '15' }));

    expect(await screen.findByRole('heading', { name: 'Treening valmis' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Võta tagasi' }));

    await waitFor(async () => {
      expect(await db.setResults.where('workoutSessionExerciseId').equals(sessionExerciseId).count()).toBe(0);
    });
    expect(await screen.findByRole('heading', { name: 'Chest Press' })).toBeInTheDocument();
  });

  it('starts a rest timer after saving a set without a skip button', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const exerciseId = createId('exercise');
    const dayExerciseId = createId('day-exercise');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: '',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.exercises.add({
      id: exerciseId,
      name: 'Chest Press',
      machineNumber: '12',
      notes: '',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.dayExercises.add({
      id: dayExerciseId,
      workoutDayId: dayId,
      exerciseId,
      sortOrder: 0,
      targetSets: 3,
      successesRequired: 1,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      restSeconds: 90,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessions.add({
      id: sessionId,
      workoutDayId: dayId,
      performedAt: timestamp,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessionExercises.add({
      id: sessionExerciseId,
      workoutSessionId: sessionId,
      dayExerciseId,
      exerciseName: 'Chest Press',
      machineNumber: '12',
      targetSets: 3,
      successesRequired: 1,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      orderIndex: 0,
    });

    render(<WorkoutPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: '15' }));

    const timer = await screen.findByText('Puhkus');
    expect(timer).toBeInTheDocument();
    expect(timer.closest('.rest-timer-panel')).toHaveClass('sticky-rest-timer');
    expect(timer.closest('.workout-primary-column')).toBe(
      screen.getByRole('heading', { name: 'Chest Press' }).closest('.workout-primary-column'),
    );
    expect(screen.getByText('1:30')).toHaveClass('rest-timer-time');
    const progress = screen.getByRole('progressbar', { name: 'Puhkus: jäänud aeg' });
    expect(progress).toHaveAttribute('aria-valuemax', '90');
    expect(progress).toHaveAttribute('aria-valuenow', '90');
    expect(progress.querySelector('.rest-timer-fill')).toHaveStyle({ width: '100%' });
    expect(screen.getByText('Kokku 1:30')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Jätan vahele' })).not.toBeInTheDocument();
  });

  it('shows an exercise-rest timer after advancing exercises', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');
    const firstDayExerciseId = createId('day-exercise');
    const secondDayExerciseId = createId('day-exercise');
    const firstSessionExerciseId = createId('session-exercise');
    const secondSessionExerciseId = createId('session-exercise');
    await db.workoutDays.add({ id: dayId, name: 'Päev', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp });
    await db.dayExercises.bulkAdd([
      { id: firstDayExerciseId, workoutDayId: dayId, exerciseId: createId('exercise'), sortOrder: 0, targetSets: 1, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 60, weightStep: 5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp },
      { id: secondDayExerciseId, workoutDayId: dayId, exerciseId: createId('exercise'), sortOrder: 1, targetSets: 1, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 100, weightStep: 5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp },
    ]);
    await db.sessions.add({ id: sessionId, workoutDayId: dayId, performedAt: timestamp, status: 'active', createdAt: timestamp, updatedAt: timestamp });
    await db.sessionExercises.bulkAdd([
      { id: firstSessionExerciseId, workoutSessionId: sessionId, dayExerciseId: firstDayExerciseId, exerciseName: 'Chest Press', machineNumber: '12', targetSets: 1, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 60, weightStep: 5, orderIndex: 0 },
      { id: secondSessionExerciseId, workoutSessionId: sessionId, dayExerciseId: secondDayExerciseId, exerciseName: 'Leg Press', machineNumber: '17', targetSets: 1, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 100, weightStep: 5, orderIndex: 1 },
    ]);

    render(<WorkoutPage />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '15' }));

    expect(await screen.findByRole('heading', { name: 'Leg Press' })).toBeInTheDocument();
    expect(screen.getByText('Harjutuste vahel')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Jätan vahele' })).not.toBeInTheDocument();
  });

  it('starts the configured exercise-rest timer after completing an exercise', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');
    const firstDayExerciseId = createId('day-exercise');
    const secondDayExerciseId = createId('day-exercise');
    const firstSessionExerciseId = createId('session-exercise');
    const secondSessionExerciseId = createId('session-exercise');
    window.localStorage.setItem('treeninguabiline-exercise-rest-seconds', '120');
    window.localStorage.setItem('treeninguabiline-show-exercise-rest-timer', 'true');

    await db.workoutDays.add({ id: dayId, name: 'Päev', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp });
    await db.dayExercises.bulkAdd([
      { id: firstDayExerciseId, workoutDayId: dayId, exerciseId: createId('exercise'), sortOrder: 0, targetSets: 1, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 60, weightStep: 5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp },
      { id: secondDayExerciseId, workoutDayId: dayId, exerciseId: createId('exercise'), sortOrder: 1, targetSets: 1, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 100, weightStep: 5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp },
    ]);
    await db.sessions.add({ id: sessionId, workoutDayId: dayId, performedAt: timestamp, status: 'active', createdAt: timestamp, updatedAt: timestamp });
    await db.sessionExercises.bulkAdd([
      { id: firstSessionExerciseId, workoutSessionId: sessionId, dayExerciseId: firstDayExerciseId, exerciseName: 'Chest Press', machineNumber: '12', targetSets: 1, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 60, weightStep: 5, orderIndex: 0 },
      { id: secondSessionExerciseId, workoutSessionId: sessionId, dayExerciseId: secondDayExerciseId, exerciseName: 'Leg Press', machineNumber: '17', targetSets: 1, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 100, weightStep: 5, orderIndex: 1 },
    ]);

    render(<WorkoutPage />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '15' }));

    expect(await screen.findByText('Harjutuste vahel')).toBeInTheDocument();
    expect(screen.getByText('2:00')).toBeInTheDocument();
  });

  it('does not restore an exercise-rest timer when it is hidden in settings', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');
    window.localStorage.setItem('treeninguabiline-show-exercise-rest-timer', 'false');
    window.localStorage.setItem('treeninguabiline-rest-timer', JSON.stringify({
      workoutSessionId: sessionId,
      sessionExerciseId,
      endsAt: Date.now() + 120_000,
      kind: 'exercise',
    }));

    await db.workoutDays.add({ id: dayId, name: 'Päev', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp });
    await db.sessions.add({ id: sessionId, workoutDayId: dayId, performedAt: timestamp, status: 'active', createdAt: timestamp, updatedAt: timestamp });
    await db.sessionExercises.add({
      id: sessionExerciseId, workoutSessionId: sessionId, dayExerciseId: createId('day-exercise'), exerciseName: 'Leg Press', machineNumber: '17',
      targetSets: 1, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 50, weightStep: 5, orderIndex: 0,
    });

    render(<WorkoutPage />);

    expect(await screen.findByText('Leg Press')).toBeInTheDocument();
    expect(screen.queryByText('Harjutuste vahel')).not.toBeInTheDocument();
    expect(window.localStorage.getItem('treeninguabiline-rest-timer')).toBeNull();
  });

  it('restores the same next exercise and an elapsed-time-adjusted rest timer after remounting', async () => {
    const startedAt = new Date('2026-07-13T10:00:00.000Z').valueOf();
    const now = vi.spyOn(Date, 'now').mockReturnValue(startedAt);
    const timestamp = nowIso();
    const dayId = createId('day');
    const exerciseId = createId('exercise');
    const dayExerciseId = createId('day-exercise');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: '',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.exercises.add({
      id: exerciseId,
      name: 'Chest Press',
      machineNumber: '12',
      notes: '',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.dayExercises.add({
      id: dayExerciseId,
      workoutDayId: dayId,
      exerciseId,
      sortOrder: 0,
      targetSets: 3,
      successesRequired: 1,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      restSeconds: 90,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessions.add({
      id: sessionId,
      workoutDayId: dayId,
      performedAt: timestamp,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessionExercises.add({
      id: sessionExerciseId,
      workoutSessionId: sessionId,
      dayExerciseId,
      exerciseName: 'Chest Press',
      machineNumber: '12',
      targetSets: 3,
      successesRequired: 1,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      orderIndex: 0,
    });

    const firstRender = render(<WorkoutPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: '15' }));

    expect(await screen.findByText('Puhkus')).toBeInTheDocument();
    expect(screen.getByText('1:30')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Chest Press' })).toBeInTheDocument();

    now.mockReturnValue(startedAt + 10_000);

    firstRender.unmount();
    render(<WorkoutPage />);

    // Wait for the active exercise first: until session exercises load, the timer
    // renders in a temporary container that is replaced once the exercise appears.
    expect(await screen.findByRole('heading', { name: 'Chest Press' })).toBeInTheDocument();
    expect(await screen.findByText('Puhkus')).toBeInTheDocument();
    expect(screen.getByText('1:20')).toBeInTheDocument();
    const progress = screen.getByRole('progressbar', { name: 'Puhkus: jäänud aeg' });
    expect(progress).toHaveAttribute('aria-valuemax', '90');
    expect(progress).toHaveAttribute('aria-valuenow', '80');
    expect(screen.getByText('Kokku 1:30')).toBeInTheDocument();
  });

  async function seedRestTimerEndingSoon() {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');
    window.localStorage.setItem('treeninguabiline-rest-timer', JSON.stringify({
      workoutSessionId: sessionId,
      sessionExerciseId,
      endsAt: Date.now() + 60_000,
      kind: 'set',
      durationSeconds: 60,
    }));

    await db.workoutDays.add({ id: dayId, name: 'Päev', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp });
    await db.sessions.add({ id: sessionId, workoutDayId: dayId, performedAt: timestamp, status: 'active', createdAt: timestamp, updatedAt: timestamp });
    await db.sessionExercises.add({
      id: sessionExerciseId, workoutSessionId: sessionId, dayExerciseId: createId('day-exercise'), exerciseName: 'Leg Press', machineNumber: '17',
      targetSets: 3, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 50, weightStep: 5, orderIndex: 0,
    });
  }

  it('plays a chime once when the rest timer runs out', async () => {
    restChime.playRestChime.mockClear();
    await seedRestTimerEndingSoon();

    render(<WorkoutPage />);

    expect(await screen.findByRole('heading', { name: 'Leg Press' })).toBeInTheDocument();
    expect(await screen.findByText('Puhkus')).toBeInTheDocument();
    const realNow = Date.now.bind(Date);
    vi.spyOn(Date, 'now').mockImplementation(() => realNow() + 61_000);
    await waitFor(() => expect(screen.queryByText('Puhkus')).not.toBeInTheDocument(), { timeout: 3000 });
    expect(restChime.playRestChime).toHaveBeenCalledTimes(1);
  });

  it('stays silent at the end of rest when the sound is turned off in settings', async () => {
    restChime.playRestChime.mockClear();
    window.localStorage.setItem('treeninguabiline-rest-end-sound', 'false');
    await seedRestTimerEndingSoon();

    render(<WorkoutPage />);

    expect(await screen.findByRole('heading', { name: 'Leg Press' })).toBeInTheDocument();
    expect(await screen.findByText('Puhkus')).toBeInTheDocument();
    const realNow = Date.now.bind(Date);
    vi.spyOn(Date, 'now').mockImplementation(() => realNow() + 61_000);
    await waitFor(() => expect(screen.queryByText('Puhkus')).not.toBeInTheDocument(), { timeout: 3000 });
    expect(restChime.playRestChime).not.toHaveBeenCalled();
  });

  it('unlocks audio on a tap during an active workout', async () => {
    restChime.unlockAudio.mockClear();
    await seedRestTimerEndingSoon();

    render(<WorkoutPage />);
    expect(await screen.findByRole('heading', { name: 'Leg Press' })).toBeInTheDocument();
    fireEvent.pointerDown(document.body);

    expect(restChime.unlockAudio).toHaveBeenCalled();
  });

  it('restores a rest timer saved without a total duration as a full bar', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');
    window.localStorage.setItem('treeninguabiline-rest-timer', JSON.stringify({
      workoutSessionId: sessionId,
      sessionExerciseId,
      endsAt: Date.now() + 45_000,
      kind: 'set',
    }));

    await db.workoutDays.add({ id: dayId, name: 'Päev', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp });
    await db.sessions.add({ id: sessionId, workoutDayId: dayId, performedAt: timestamp, status: 'active', createdAt: timestamp, updatedAt: timestamp });
    await db.sessionExercises.add({
      id: sessionExerciseId, workoutSessionId: sessionId, dayExerciseId: createId('day-exercise'), exerciseName: 'Leg Press', machineNumber: '17',
      targetSets: 3, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 50, weightStep: 5, orderIndex: 0,
    });

    render(<WorkoutPage />);

    expect(await screen.findByRole('heading', { name: 'Leg Press' })).toBeInTheDocument();
    const progress = await screen.findByRole('progressbar', { name: 'Puhkus: jäänud aeg' });
    expect(progress).toHaveAttribute('aria-valuemax', '45');
    expect(progress.querySelector('.rest-timer-fill')).toHaveStyle({ width: '100%' });
  });

  it('uses mobile-friendly numeric keyboards for failed reps and target editing', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const exerciseId = createId('exercise');
    const dayExerciseId = createId('day-exercise');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: '',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.exercises.add({
      id: exerciseId,
      name: 'Chest Press',
      machineNumber: '12',
      notes: '',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.dayExercises.add({
      id: dayExerciseId,
      workoutDayId: dayId,
      exerciseId,
      sortOrder: 0,
      targetSets: 3,
      successesRequired: 1,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      restSeconds: 90,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessions.add({
      id: sessionId,
      workoutDayId: dayId,
      performedAt: timestamp,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessionExercises.add({
      id: sessionExerciseId,
      workoutSessionId: sessionId,
      dayExerciseId,
      exerciseName: 'Chest Press',
      machineNumber: '12',
      targetSets: 3,
      successesRequired: 1,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      orderIndex: 0,
    });

    render(<WorkoutPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Ei tulnud täis' }));
    expect(screen.getByLabelText('Tegelikud kordused')).toHaveAttribute('inputmode', 'numeric');

    await user.click(screen.getByRole('button', { name: /^Muuda sihti$/i }));
    expect(screen.getByLabelText('Raskus (kg)')).toHaveAttribute('inputmode', 'decimal');
    expect(screen.getByLabelText('Seeriate arv')).toHaveAttribute('inputmode', 'numeric');
  });

  it('shows a dedicated visible target edit button inside the active exercise card', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: '',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessions.add({
      id: sessionId,
      workoutDayId: dayId,
      performedAt: timestamp,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessionExercises.add({
      id: sessionExerciseId,
      workoutSessionId: sessionId,
      dayExerciseId: createId('day-exercise'),
      exerciseName: 'Chest Press',
      machineNumber: '12',
      targetSets: 3,
      successesRequired: 1,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      orderIndex: 0,
    });

    render(<WorkoutPage />);

    const workoutCard = await screen.findByTestId('active-workout-card');
    expect(within(workoutCard).getByRole('button', { name: 'Muuda sihti' })).toBeInTheDocument();
  });

  it('shows exercise notes history and lets the user add a note', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const exerciseId = createId('exercise');
    const dayExerciseId = createId('day-exercise');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: '',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.exercises.add({
      id: exerciseId,
      name: 'Chest Press',
      machineNumber: '12',
      notes: '',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.dayExercises.add({
      id: dayExerciseId,
      workoutDayId: dayId,
      exerciseId,
      sortOrder: 0,
      targetSets: 3,
      successesRequired: 1,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      restSeconds: 90,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessions.add({
      id: sessionId,
      workoutDayId: dayId,
      performedAt: timestamp,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessionExercises.add({
      id: sessionExerciseId,
      workoutSessionId: sessionId,
      dayExerciseId,
      exerciseName: 'Chest Press',
      machineNumber: '12',
      targetSets: 3,
      successesRequired: 1,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      orderIndex: 0,
    });

    await db.exerciseEvents.add({
      id: 'event-1',
      exerciseId,
      sessionExerciseId: null,
      createdAt: '2026-07-27T10:00:00.000Z',
      type: 'note',
      actor: 'user',
      field: null,
      fromValue: null,
      toValue: null,
      noteText: 'Hoia küünarnukid all',
    });

    render(<WorkoutPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Märkmed' }));

    expect(screen.getByText('Sama harjutuse märkmed ja muudatused')).toBeInTheDocument();
    expect(screen.getByText(/Hoia küünarnukid all/)).toBeInTheDocument();

    await user.type(screen.getByLabelText('Lisa märkus'), 'Uus märkus');
    await user.click(screen.getByRole('button', { name: 'Salvesta märkus' }));

    expect(await screen.findByText(/Uus märkus/)).toBeInTheDocument();
  });

  it('allows changing the active exercise target during a workout', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const exerciseId = createId('exercise');
    const dayExerciseId = createId('day-exercise');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: '',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.exercises.add({
      id: exerciseId,
      name: 'Chest Press',
      machineNumber: '12',
      notes: '',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.dayExercises.add({
      id: dayExerciseId,
      workoutDayId: dayId,
      exerciseId,
      sortOrder: 0,
      targetSets: 3,
      successesRequired: 1,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      restSeconds: 90,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessions.add({
      id: sessionId,
      workoutDayId: dayId,
      performedAt: timestamp,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessionExercises.add({
      id: sessionExerciseId,
      workoutSessionId: sessionId,
      dayExerciseId,
      exerciseName: 'Chest Press',
      machineNumber: '12',
      targetSets: 3,
      successesRequired: 1,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      orderIndex: 0,
    });

    render(<WorkoutPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /^Muuda sihti$/i }));
    await user.clear(screen.getByLabelText('Seeriate arv'));
    await user.type(screen.getByLabelText('Seeriate arv'), '4');
    await user.clear(screen.getByLabelText('Min kordused'));
    await user.type(screen.getByLabelText('Min kordused'), '8');
    await user.clear(screen.getByLabelText('Max kordused'));
    await user.type(screen.getByLabelText('Max kordused'), '12');
    await user.clear(screen.getByLabelText('Raskus (kg)'));
    await user.type(screen.getByLabelText('Raskus (kg)'), '45');
    await user.click(screen.getByRole('button', { name: 'Salvesta siht' }));

    expect(await screen.findByText((content) => content.includes('4 x 8-12 x 45 kg'))).toBeInTheDocument();
    expect(await db.sessionExercises.get(sessionExerciseId)).toMatchObject({
      targetSets: 4,
      targetRepsMin: 8,
      targetRepsMax: 12,
      currentWeight: 45,
    });
    expect(await db.dayExercises.get(dayExerciseId)).toMatchObject({
      targetSets: 4,
      targetRepsMin: 8,
      targetRepsMax: 12,
      currentWeight: 45,
    });
    const changeEvents = await db.exerciseEvents.orderBy('createdAt').toArray();
    expect(changeEvents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          actor: 'user',
          field: 'targetSets',
          fromValue: '3',
          toValue: '4',
        }),
        expect.objectContaining({
          actor: 'user',
          field: 'targetReps',
          fromValue: '10-15',
          toValue: '8-12',
        }),
        expect.objectContaining({
          actor: 'user',
          field: 'currentWeight',
          fromValue: '60 kg',
          toValue: '45 kg',
        }),
      ]),
    );
  });

  it('allows editing a completed set from the set dot controls', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: '',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessions.add({
      id: sessionId,
      workoutDayId: dayId,
      performedAt: timestamp,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessionExercises.add({
      id: sessionExerciseId,
      workoutSessionId: sessionId,
      dayExerciseId: createId('day-exercise'),
      exerciseName: 'Chest Press',
      machineNumber: '12',
      targetSets: 3,
      successesRequired: 1,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      orderIndex: 0,
    });

    await db.setResults.add({
      id: `${sessionExerciseId}-1`,
      workoutSessionExerciseId: sessionExerciseId,
      setNumber: 1,
      status: 'success',
      completedReps: 15,
      usedWeight: 60,
    });

    render(<WorkoutPage />);
    const user = userEvent.setup();

    let editor: HTMLElement | null = null;
    await waitFor(async () => {
      fireEvent.click(await screen.findByTestId('set-dot-1'));
      editor = screen.getByText('Muuda seeriat 1');
      expect(editor).toBeInTheDocument();
    });
    expect(editor).toBeTruthy();
    const editorCard = editor!.closest('.inline-set-editor') as HTMLElement | null;
    expect(editorCard).toBeTruthy();
    await user.click(within(editorCard!).getByRole('button', { name: 'Ei tulnud täis' }));
    await user.clear(within(editorCard!).getByLabelText('Tegelikud kordused'));
    await user.type(within(editorCard!).getByLabelText('Tegelikud kordused'), '8');
    await user.click(within(editorCard!).getByRole('button', { name: 'Salvesta muudatus' }));

    await waitFor(() => {
      expect(screen.getByTestId('set-dot-1')).toHaveClass('set-dot-failed');
    });
    expect((await db.setResults.get(`${sessionExerciseId}-1`))?.completedReps).toBe(8);
  });

  it('allows deleting a saved set from the set dot editor', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: '',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessions.add({
      id: sessionId,
      workoutDayId: dayId,
      performedAt: timestamp,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessionExercises.add({
      id: sessionExerciseId,
      workoutSessionId: sessionId,
      dayExerciseId: createId('day-exercise'),
      exerciseName: 'Chest Press',
      machineNumber: '12',
      targetSets: 3,
      successesRequired: 1,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      orderIndex: 0,
    });

    await db.setResults.add({
      id: `${sessionExerciseId}-1`,
      workoutSessionExerciseId: sessionExerciseId,
      setNumber: 1,
      status: 'failed',
      completedReps: 8,
      usedWeight: 60,
    });

    render(<WorkoutPage />);
    const user = userEvent.setup();

    let editor: HTMLElement | null = null;
    await waitFor(async () => {
      fireEvent.click(await screen.findByTestId('set-dot-1'));
      editor = screen.getByText('Muuda seeriat 1');
      expect(editor).toBeInTheDocument();
    });
    expect(editor).toBeTruthy();
    const editorCard = editor!.closest('.inline-set-editor') as HTMLElement | null;
    expect(editorCard).toBeTruthy();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    await user.click(within(editorCard!).getByRole('button', { name: 'Kustuta seeria' }));

    expect(confirm).toHaveBeenCalledWith('Kustutada seeria 1? Seda ei saa tagasi võtta.');
    await waitFor(async () => {
      expect(await db.setResults.get(`${sessionExerciseId}-1`)).toBeUndefined();
    });
    expect(screen.getByTestId('set-dot-1')).toHaveClass('set-dot-pending');
    confirm.mockRestore();
  });

  it('keeps a saved set when set deletion is not confirmed', async () => {
    const { sessionExerciseId } = await seedActiveWorkoutWithSavedSet();
    render(<WorkoutPage />);
    const user = userEvent.setup();
    const editorCard = await openSetEditor();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    await user.click(within(editorCard).getByRole('button', { name: 'Kustuta seeria' }));

    expect(confirm).toHaveBeenCalled();
    expect(await db.setResults.get(`${sessionExerciseId}-1`)).toMatchObject({ status: 'failed', completedReps: 8 });
    expect(within(editorCard).getByText('Muuda seeriat 1')).toBeInTheDocument();
    confirm.mockRestore();
  });

  it('rejects a blank actual result when editing a saved set', async () => {
    const { sessionExerciseId } = await seedActiveWorkoutWithSavedSet();
    render(<WorkoutPage />);
    const user = userEvent.setup();
    const editorCard = await openSetEditor();

    await user.clear(within(editorCard).getByLabelText('Tegelikud kordused'));
    await user.click(within(editorCard).getByRole('button', { name: 'Salvesta muudatus' }));

    expect(within(editorCard).getByRole('alert')).toHaveTextContent('Sisesta kehtiv tegelik tulemus.');
    expect(await db.setResults.get(`${sessionExerciseId}-1`)).toMatchObject({ status: 'failed', completedReps: 8 });

    await user.type(within(editorCard).getByLabelText('Tegelikud kordused'), '-1');
    await user.click(within(editorCard).getByRole('button', { name: 'Salvesta muudatus' }));
    expect(within(editorCard).getByRole('alert')).toHaveTextContent('Sisesta kehtiv tegelik tulemus.');
    expect((await db.setResults.get(`${sessionExerciseId}-1`))?.completedReps).toBe(8);

    await user.clear(within(editorCard).getByLabelText('Tegelikud kordused'));
    await user.type(within(editorCard).getByLabelText('Tegelikud kordused'), '9');
    expect(within(editorCard).queryByRole('alert')).not.toBeInTheDocument();
    await user.click(within(editorCard).getByRole('button', { name: 'Salvesta muudatus' }));

    await waitFor(async () => {
      expect((await db.setResults.get(`${sessionExerciseId}-1`))?.completedReps).toBe(9);
    });
    expect(screen.queryByText('Muuda seeriat 1')).not.toBeInTheDocument();
  });

  it('shows a visible error and saves nothing for invalid target edits', async () => {
    const { sessionExerciseId, dayExerciseId } = await seedActiveWorkoutWithSavedSet();
    render(<WorkoutPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /^Muuda sihti$/i }));
    const saveTarget = () => user.click(screen.getByRole('button', { name: 'Salvesta siht' }));

    await user.clear(screen.getByLabelText('Seeriate arv'));
    await saveTarget();
    expect(screen.getByRole('alert')).toHaveTextContent('Täida kõik väljad.');

    await user.type(screen.getByLabelText('Seeriate arv'), '0');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await saveTarget();
    expect(screen.getByRole('alert')).toHaveTextContent('Seeriate arv peab olema vähemalt 1.');

    await user.clear(screen.getByLabelText('Seeriate arv'));
    await user.type(screen.getByLabelText('Seeriate arv'), '3');
    await user.clear(screen.getByLabelText('Max kordused'));
    await user.type(screen.getByLabelText('Max kordused'), '5');
    await saveTarget();
    expect(screen.getByRole('alert')).toHaveTextContent('Maksimum ei tohi olla väiksem kui miinimum.');

    await user.clear(screen.getByLabelText('Max kordused'));
    await user.type(screen.getByLabelText('Max kordused'), '15');
    await user.clear(screen.getByLabelText('Raskus (kg)'));
    await user.type(screen.getByLabelText('Raskus (kg)'), '-5');
    await saveTarget();
    expect(screen.getByRole('alert')).toHaveTextContent('Raskus ja puhkeaeg ei tohi olla negatiivsed.');

    expect(screen.getByRole('heading', { name: 'Muuda sihti' })).toBeInTheDocument();
    expect(await db.sessionExercises.get(sessionExerciseId)).toMatchObject({
      targetSets: 3, targetRepsMin: 10, targetRepsMax: 15, currentWeight: 60,
    });
    expect(await db.dayExercises.get(dayExerciseId)).toMatchObject({
      targetSets: 3, targetRepsMin: 10, targetRepsMax: 15, currentWeight: 60, restSeconds: 90,
    });
    expect(await db.exerciseEvents.count()).toBe(0);

    await user.clear(screen.getByLabelText('Raskus (kg)'));
    await user.type(screen.getByLabelText('Raskus (kg)'), '65');
    await saveTarget();
    await waitFor(async () => {
      expect((await db.sessionExercises.get(sessionExerciseId))?.currentWeight).toBe(65);
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('rejects fewer target sets than already saved sets with a visible message', async () => {
    const { sessionExerciseId } = await seedActiveWorkoutWithSavedSet({ savedSets: 2 });
    render(<WorkoutPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /^Muuda sihti$/i }));
    await user.clear(screen.getByLabelText('Seeriate arv'));
    await user.type(screen.getByLabelText('Seeriate arv'), '1');
    await user.click(screen.getByRole('button', { name: 'Salvesta siht' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Seeriate arv peab olema vähemalt 2.');
    expect((await db.sessionExercises.get(sessionExerciseId))?.targetSets).toBe(3);
  });

  it('points to Harjutused and Kavad when no active workout days exist', async () => {
    const timestamp = nowIso();
    await db.workoutDays.add({ id: createId('day'), name: 'Arhiivis', notes: '', sortOrder: 0, isArchived: true, createdAt: timestamp, updatedAt: timestamp });

    render(<WorkoutPage />);

    expect(await screen.findByText('Lisa harjutused lehel Harjutused ja treeningpäevad lehel Kavad.')).toBeInTheDocument();
  });

  it('allows moving an upcoming exercise to be next in the active workout', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: '',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessions.add({
      id: sessionId,
      workoutDayId: dayId,
      performedAt: timestamp,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessionExercises.bulkAdd([
      {
        id: createId('session-exercise'),
        workoutSessionId: sessionId,
        dayExerciseId: createId('day-exercise'),
        exerciseName: 'Chest Press',
        machineNumber: '12',
        targetSets: 3,
        successesRequired: 1,
        repMode: 'range',
        targetRepsMin: 10,
        targetRepsMax: 15,
        currentWeight: 60,
        weightStep: 5,
        orderIndex: 0,
      },
      {
        id: createId('session-exercise'),
        workoutSessionId: sessionId,
        dayExerciseId: createId('day-exercise'),
        exerciseName: 'Shoulder Press',
        machineNumber: '14',
        targetSets: 3,
        successesRequired: 1,
        repMode: 'range',
        targetRepsMin: 10,
        targetRepsMax: 15,
        currentWeight: 40,
        weightStep: 5,
        orderIndex: 1,
      },
      {
        id: createId('session-exercise'),
        workoutSessionId: sessionId,
        dayExerciseId: createId('day-exercise'),
        exerciseName: 'Leg Press',
        machineNumber: '17',
        targetSets: 3,
        successesRequired: 1,
        repMode: 'range',
        targetRepsMin: 10,
        targetRepsMax: 15,
        currentWeight: 100,
        weightStep: 5,
        orderIndex: 2,
      },
    ]);

    render(<WorkoutPage />);
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'Chest Press' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tee Leg Press järgmisena' }));

    expect(await screen.findByRole('heading', { name: 'Leg Press' })).toBeInTheDocument();
  });

  it('allows swiping an upcoming exercise row to make it next on touch devices', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');
    const firstId = createId('session-exercise');
    const secondId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: '',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessions.add({
      id: sessionId,
      workoutDayId: dayId,
      performedAt: timestamp,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessionExercises.bulkAdd([
      {
        id: firstId,
        workoutSessionId: sessionId,
        dayExerciseId: createId('day-exercise'),
        exerciseName: 'Chest Press',
        machineNumber: '12',
        targetSets: 3,
        successesRequired: 1,
        repMode: 'range',
        targetRepsMin: 10,
        targetRepsMax: 15,
        currentWeight: 60,
        weightStep: 5,
        orderIndex: 0,
      },
      {
        id: secondId,
        workoutSessionId: sessionId,
        dayExerciseId: createId('day-exercise'),
        exerciseName: 'Leg Press',
        machineNumber: '17',
        targetSets: 3,
        successesRequired: 1,
        repMode: 'range',
        targetRepsMin: 10,
        targetRepsMax: 15,
        currentWeight: 100,
        weightStep: 5,
        orderIndex: 1,
      },
    ]);

    render(<WorkoutPage />);

    expect(await screen.findByRole('heading', { name: 'Chest Press' })).toBeInTheDocument();
    const swipeRow = screen.getByTestId(`upcoming-row-${secondId}`);

    fireEvent.touchStart(swipeRow, { changedTouches: [{ clientX: 240 }] });
    fireEvent.touchEnd(swipeRow, { changedTouches: [{ clientX: 120 }] });

    expect(await screen.findByRole('heading', { name: 'Leg Press' })).toBeInTheDocument();
  });

  it('marks an active workout with saved sets as aborted and returns to day preview', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const exerciseId = createId('exercise');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: 'Testpäev',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.exercises.add({
      id: exerciseId,
      name: 'Chest Press',
      machineNumber: '12',
      notes: '',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.dayExercises.add({
      id: createId('day-exercise'),
      workoutDayId: dayId,
      exerciseId,
      sortOrder: 0,
      targetSets: 3,
      successesRequired: 1,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      restSeconds: 90,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessions.add({
      id: sessionId,
      workoutDayId: dayId,
      performedAt: timestamp,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessionExercises.add({
      id: sessionExerciseId,
      workoutSessionId: sessionId,
      dayExerciseId: createId('day-exercise'),
      exerciseName: 'Chest Press',
      machineNumber: '12',
      targetSets: 3,
      successesRequired: 1,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      orderIndex: 0,
    });
    await db.setResults.add({
      id: createId('set-result'),
      workoutSessionExerciseId: sessionExerciseId,
      setNumber: 1,
      status: 'success',
      completedReps: 15,
      usedWeight: 60,
    });

    render(<WorkoutPage />);

    await holdToConfirm('Katkesta treening');

    await waitFor(async () => {
      expect(await db.sessions.get(sessionId)).toMatchObject({ status: 'aborted' });
      expect(await db.sessionExercises.count()).toBe(1);
      expect(await db.setResults.count()).toBe(1);
      expect(screen.getByText('Valitud päev')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Alusta treeningut' })).toBeInTheDocument();
    });
  });

  it('ends a workout early, keeping saved sets and progressing only fully completed exercises', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');
    const doneDayExerciseId = createId('day-exercise');
    const skippedDayExerciseId = createId('day-exercise');
    const doneSessionExerciseId = createId('session-exercise');
    const skippedSessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({ id: dayId, name: 'Päev 1', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp });
    await db.dayExercises.bulkAdd([
      {
        id: doneDayExerciseId, workoutDayId: dayId, exerciseId: createId('exercise'), sortOrder: 0, targetSets: 3, successesRequired: 1,
        repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 60, weightStep: 5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp,
      },
      {
        id: skippedDayExerciseId, workoutDayId: dayId, exerciseId: createId('exercise'), sortOrder: 1, targetSets: 3, successesRequired: 1,
        repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 40, weightStep: 5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp,
      },
    ]);
    await db.sessions.add({ id: sessionId, workoutDayId: dayId, performedAt: timestamp, status: 'active', createdAt: timestamp, updatedAt: timestamp });
    await db.sessionExercises.bulkAdd([
      {
        id: doneSessionExerciseId, workoutSessionId: sessionId, dayExerciseId: doneDayExerciseId, exerciseName: 'Chest Press', machineNumber: '12',
        targetSets: 3, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 60, weightStep: 5, orderIndex: 0,
      },
      {
        id: skippedSessionExerciseId, workoutSessionId: sessionId, dayExerciseId: skippedDayExerciseId, exerciseName: 'Leg Press', machineNumber: '3',
        targetSets: 3, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 40, weightStep: 5, orderIndex: 1,
      },
    ]);
    await db.setResults.bulkAdd([1, 2, 3].map((setNumber) => ({
      id: `${doneSessionExerciseId}-${setNumber}`,
      workoutSessionExerciseId: doneSessionExerciseId,
      setNumber,
      status: 'success' as const,
      completedReps: 15,
      usedWeight: 60,
    })));
    await db.setResults.add({
      id: `${skippedSessionExerciseId}-1`,
      workoutSessionExerciseId: skippedSessionExerciseId,
      setNumber: 1,
      status: 'success',
      completedReps: 15,
      usedWeight: 40,
    });

    render(<WorkoutPage />);

    expect(await screen.findByText('Tehtud 1 / 2')).toBeInTheDocument();
    await holdToConfirm('Lõpeta treening');

    expect(await screen.findByText('Järgmine siht')).toBeInTheDocument();
    await waitFor(async () => {
      expect(await db.sessions.get(sessionId)).toMatchObject({ status: 'completed' });
      expect(await db.setResults.count()).toBe(4);
      expect((await db.dayExercises.get(doneDayExerciseId))?.currentWeight).toBe(65);
    });
    expect(await db.dayExercises.get(skippedDayExerciseId)).toMatchObject({ currentWeight: 40, targetRepsMin: 10, targetRepsMax: 15 });
    expect(
      (await db.exerciseEvents.toArray()).filter((event) => event.sessionExerciseId === skippedSessionExerciseId),
    ).toHaveLength(0);
  });

  it('does not offer to end a workout early before any set is saved', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');

    await db.workoutDays.add({ id: dayId, name: 'Päev 1', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp });
    await db.sessions.add({ id: sessionId, workoutDayId: dayId, performedAt: timestamp, status: 'active', createdAt: timestamp, updatedAt: timestamp });
    await db.sessionExercises.add({
      id: createId('session-exercise'), workoutSessionId: sessionId, dayExerciseId: createId('day-exercise'), exerciseName: 'Chest Press', machineNumber: '12',
      targetSets: 3, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 60, weightStep: 5, orderIndex: 0,
    });

    render(<WorkoutPage />);

    expect(await screen.findByRole('button', { name: 'Katkesta treening' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lõpeta treening' })).not.toBeInTheDocument();
  });

  it('deletes an active workout with no saved sets', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const exerciseId = createId('exercise');
    const sessionId = createId('session');

    await db.workoutDays.add({ id: dayId, name: 'Päev 1', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp });
    await db.exercises.add({ id: exerciseId, name: 'Chest Press', machineNumber: '12', notes: '', createdAt: timestamp, updatedAt: timestamp });
    await db.dayExercises.add({
      id: createId('day-exercise'), workoutDayId: dayId, exerciseId, sortOrder: 0, targetSets: 3, successesRequired: 1,
      repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 60, weightStep: 5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp,
    });
    await db.sessions.add({ id: sessionId, workoutDayId: dayId, performedAt: timestamp, status: 'active', createdAt: timestamp, updatedAt: timestamp });
    await db.sessionExercises.add({
      id: createId('session-exercise'), workoutSessionId: sessionId, dayExerciseId: createId('day-exercise'), exerciseName: 'Chest Press', machineNumber: '12',
      targetSets: 3, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 60, weightStep: 5, orderIndex: 0,
    });

    render(<WorkoutPage />);

    await holdToConfirm('Katkesta treening');

    await waitFor(async () => {
      expect(await db.sessions.get(sessionId)).toBeUndefined();
      expect(await db.sessionExercises.count()).toBe(0);
      expect(screen.getByText('Valitud päev')).toBeInTheDocument();
    });
  });

  it('does not raise the target after only one successful workout when successesRequired is 2', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const dayExerciseId = createId('day-exercise');
    const sessionId = createId('session');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: '',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.dayExercises.add({
      id: dayExerciseId,
      workoutDayId: dayId,
      exerciseId: createId('exercise'),
      sortOrder: 0,
      targetSets: 3,
      successesRequired: 2,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      restSeconds: 90,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessions.add({
      id: sessionId,
      workoutDayId: dayId,
      performedAt: timestamp,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessionExercises.add({
      id: createId('session-exercise'),
      workoutSessionId: sessionId,
      dayExerciseId,
      exerciseName: 'Chest Press',
      machineNumber: '12',
      targetSets: 3,
      successesRequired: 2,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      orderIndex: 0,
    });

    render(<WorkoutPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: '15' }));
    await user.click(await screen.findByRole('button', { name: '15' }));
    await user.click(await screen.findByRole('button', { name: '15' }));
    await screen.findByText('Treening valmis');
    await holdToConfirm('Lõpeta treening');

    const nextTargetHeading = await screen.findByText('Järgmine siht');
    expect(nextTargetHeading).toBeInTheDocument();
    expect(within(nextTargetHeading.closest('.panel') as HTMLElement).getByText('3 x 10-15 x 60 kg')).toBeInTheDocument();
    expect(screen.getByText(/Õnnestumine on kirjas, kuid enne tõusu on vaja veel järjestikust õnnestumist/)).toBeInTheDocument();
    const startWorkout = await screen.findByRole('button', { name: 'Alusta treeningut' });
    expect(nextTargetHeading.compareDocumentPosition(startWorkout) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);

    await waitFor(async () => {
      expect((await db.dayExercises.get(dayExerciseId))?.currentWeight).toBe(60);
    });
  });

  it('raises the target on the second consecutive successful workout when successesRequired is 2', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const dayExerciseId = createId('day-exercise');
    const completedSessionId = createId('session');
    const activeSessionId = createId('session');
    const completedSessionExerciseId = createId('session-exercise');
    const activeSessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: '',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.dayExercises.add({
      id: dayExerciseId,
      workoutDayId: dayId,
      exerciseId: createId('exercise'),
      sortOrder: 0,
      targetSets: 3,
      successesRequired: 2,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      restSeconds: 90,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessions.bulkAdd([
      {
        id: completedSessionId,
        workoutDayId: dayId,
        performedAt: timestamp,
        status: 'completed',
        createdAt: timestamp,
        updatedAt: timestamp,
      },
      {
        id: activeSessionId,
        workoutDayId: dayId,
        performedAt: timestamp,
        status: 'active',
        createdAt: timestamp,
        updatedAt: timestamp,
      },
    ]);

    await db.sessionExercises.bulkAdd([
      {
        id: completedSessionExerciseId,
        workoutSessionId: completedSessionId,
        dayExerciseId,
        exerciseName: 'Chest Press',
        machineNumber: '12',
        targetSets: 3,
        successesRequired: 2,
        repMode: 'range',
        targetRepsMin: 10,
        targetRepsMax: 15,
        currentWeight: 60,
        weightStep: 5,
        orderIndex: 0,
      },
      {
        id: activeSessionExerciseId,
        workoutSessionId: activeSessionId,
        dayExerciseId,
        exerciseName: 'Chest Press',
        machineNumber: '12',
        targetSets: 3,
        successesRequired: 2,
        repMode: 'range',
        targetRepsMin: 10,
        targetRepsMax: 15,
        currentWeight: 60,
        weightStep: 5,
        orderIndex: 0,
      },
    ]);

    await db.setResults.bulkAdd([
      {
        id: `${completedSessionExerciseId}-1`,
        workoutSessionExerciseId: completedSessionExerciseId,
        setNumber: 1,
        status: 'success',
        completedReps: 15,
        usedWeight: 60,
      },
      {
        id: `${completedSessionExerciseId}-2`,
        workoutSessionExerciseId: completedSessionExerciseId,
        setNumber: 2,
        status: 'success',
        completedReps: 15,
        usedWeight: 60,
      },
      {
        id: `${completedSessionExerciseId}-3`,
        workoutSessionExerciseId: completedSessionExerciseId,
        setNumber: 3,
        status: 'success',
        completedReps: 15,
        usedWeight: 60,
      },
    ]);

    render(<WorkoutPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: '15' }));
    await user.click(await screen.findByRole('button', { name: '15' }));
    await user.click(await screen.findByRole('button', { name: '15' }));
    await screen.findByText('Treening valmis');
    await holdToConfirm('Lõpeta treening');

    const nextTargetPanel = (await screen.findByText('Järgmine siht')).closest('.panel') as HTMLElement;
    expect(within(nextTargetPanel).getByText('3 x 10-15 x 65 kg')).toBeInTheDocument();
    expect(await db.exerciseEvents.toArray()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          actor: 'automation',
          field: 'currentWeight',
          fromValue: '60 kg',
          toValue: '65 kg',
        }),
      ]),
    );

    await waitFor(async () => {
      expect((await db.dayExercises.get(dayExerciseId))?.currentWeight).toBe(65);
    });
  });

  it('celebrates new weight and estimated 1RM records in the workout summary', async () => {
    const timestamp = nowIso();
    const yesterday = new Date(Date.now() - 86_400_000).toISOString();
    const dayId = createId('day');
    const exerciseId = createId('exercise');
    const dayExerciseId = createId('day-exercise');
    await db.workoutDays.add({ id: dayId, name: 'Päev 1', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp });
    await db.exercises.add({ id: exerciseId, name: 'Chest Press', machineNumber: '12', notes: '', createdAt: timestamp, updatedAt: timestamp });
    await db.dayExercises.add({ id: dayExerciseId, workoutDayId: dayId, exerciseId, sortOrder: 0, targetSets: 3, successesRequired: 1, repMode: 'range', targetRepsMin: 8, targetRepsMax: 10, currentWeight: 65, weightStep: 5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp });
    await db.sessions.bulkAdd([
      { id: 'pr-previous', workoutDayId: dayId, performedAt: yesterday, status: 'completed', createdAt: yesterday, updatedAt: yesterday },
      { id: 'pr-active', workoutDayId: dayId, performedAt: timestamp, status: 'active', createdAt: timestamp, updatedAt: timestamp },
    ]);
    const base = { dayExerciseId, exerciseId, exerciseName: 'Chest Press', machineNumber: '12', targetSets: 3, successesRequired: 1, repMode: 'range' as const, targetRepsMin: 8, targetRepsMax: 10, weightStep: 5, orderIndex: 0 };
    await db.sessionExercises.bulkAdd([
      { ...base, id: 'pr-previous-exercise', workoutSessionId: 'pr-previous', currentWeight: 60 },
      { ...base, id: 'pr-active-exercise', workoutSessionId: 'pr-active', currentWeight: 65 },
    ]);
    await db.setResults.bulkAdd([1, 2, 3].map((setNumber) => ({
      id: `pr-previous-${setNumber}`, workoutSessionExerciseId: 'pr-previous-exercise', setNumber, status: 'success' as const, completedReps: 10, usedWeight: 60,
    })));

    render(<WorkoutPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: '10' }));
    await user.click(await screen.findByRole('button', { name: '10' }));
    await user.click(await screen.findByRole('button', { name: '10' }));
    await screen.findByText('Treening valmis');
    await holdToConfirm('Lõpeta treening');

    expect(await screen.findByText('Uus rekord! 🏆 Sel treeningul tuli 2 isiklikku rekordit.')).toBeInTheDocument();
    expect(screen.getByText('🏆 Uus raskuse rekord: 65 kg × 10 (varem 60 kg)')).toBeInTheDocument();
    expect(screen.getByText('🏆 Uus hinnanguline 1RM: 86,7 kg (65 kg × 10, varem 80 kg)')).toBeInTheDocument();
  });

  it('stores the actual used weight for sets saved after a weight change', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: '',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessions.add({
      id: sessionId,
      workoutDayId: dayId,
      performedAt: timestamp,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessionExercises.add({
      id: sessionExerciseId,
      workoutSessionId: sessionId,
      dayExerciseId: createId('day-exercise'),
      exerciseName: 'Chest Press',
      machineNumber: '12',
      targetSets: 3,
      successesRequired: 1,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 60,
      weightStep: 5,
      orderIndex: 0,
    });

    render(<WorkoutPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /^Muuda sihti$/i }));
    await user.clear(screen.getByLabelText('Raskus (kg)'));
    await user.type(screen.getByLabelText('Raskus (kg)'), '45');
    await user.click(screen.getByRole('button', { name: 'Salvesta siht' }));
    await user.click(await screen.findByRole('button', { name: '15' }));

    expect((await db.setResults.get(`${sessionExerciseId}-1`))?.usedWeight).toBe(45);
  });

  it('opens the target editor inside the active workout card and saves rest time for the next set', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const dayExerciseId = createId('day-exercise');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: '',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.dayExercises.add({
      id: dayExerciseId,
      workoutDayId: dayId,
      exerciseId: createId('exercise'),
      sortOrder: 0,
      targetSets: 3,
      successesRequired: 1,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 50,
      weightStep: 5,
      restSeconds: 90,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessions.add({
      id: sessionId,
      workoutDayId: dayId,
      performedAt: timestamp,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessionExercises.add({
      id: sessionExerciseId,
      workoutSessionId: sessionId,
      dayExerciseId,
      exerciseName: 'Chest Press',
      machineNumber: '12',
      targetSets: 3,
      successesRequired: 1,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 50,
      weightStep: 5,
      orderIndex: 0,
    });

    render(<WorkoutPage />);
    const user = userEvent.setup();

    const workoutCard = await screen.findByTestId('active-workout-card');
    await user.click(within(workoutCard).getByRole('button', { name: /^Muuda sihti$/i }));

    expect(within(workoutCard).getByRole('heading', { name: 'Muuda sihti' })).toBeInTheDocument();
    expect(within(workoutCard).getByLabelText('Puhkeaeg seeriate vahel (sek)')).toHaveValue(90);

    await user.clear(within(workoutCard).getByLabelText('Puhkeaeg seeriate vahel (sek)'));
    await user.type(within(workoutCard).getByLabelText('Puhkeaeg seeriate vahel (sek)'), '120');
    await user.click(within(workoutCard).getByRole('button', { name: 'Salvesta siht' }));

    await waitFor(async () => {
      expect((await db.dayExercises.get(dayExerciseId))?.restSeconds).toBe(120);
    });

    await user.click(await screen.findByRole('button', { name: '15' }));
    expect(await screen.findByText('2:00')).toBeInTheDocument();
  });

  it('uses the final session weight as the next base weight when progression does not advance', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const dayExerciseId = createId('day-exercise');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: '',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.dayExercises.add({
      id: dayExerciseId,
      workoutDayId: dayId,
      exerciseId: createId('exercise'),
      sortOrder: 0,
      targetSets: 3,
      successesRequired: 2,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 50,
      weightStep: 5,
      restSeconds: 90,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessions.add({
      id: sessionId,
      workoutDayId: dayId,
      performedAt: timestamp,
      status: 'active',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessionExercises.add({
      id: sessionExerciseId,
      workoutSessionId: sessionId,
      dayExerciseId,
      exerciseName: 'Chest Press',
      machineNumber: '12',
      targetSets: 3,
      successesRequired: 2,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 50,
      weightStep: 5,
      orderIndex: 0,
    });

    render(<WorkoutPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /^Muuda sihti$/i }));
    await user.clear(screen.getByLabelText('Raskus (kg)'));
    await user.type(screen.getByLabelText('Raskus (kg)'), '45');
    await user.click(screen.getByRole('button', { name: 'Salvesta siht' }));
    await user.click(await screen.findByRole('button', { name: '15' }));
    await user.click(await screen.findByRole('button', { name: '15' }));
    await user.click(await screen.findByRole('button', { name: '15' }));
    await screen.findByText('Treening valmis');
    await holdToConfirm('Lõpeta treening');

    const nextTargetHeading = await screen.findByText('Järgmine siht');
    expect(nextTargetHeading).toBeInTheDocument();
    const nextTargetPanel = nextTargetHeading.closest('.panel') as HTMLElement | null;
    expect(nextTargetPanel).toBeTruthy();
    expect(within(nextTargetPanel!).getByText('3 x 10-15 x 45 kg')).toBeInTheDocument();

    await waitFor(async () => {
      expect((await db.dayExercises.get(dayExerciseId))?.currentWeight).toBe(45);
    });
  });

  it('applies the progression step on top of the final session weight', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const dayExerciseId = createId('day-exercise');
    const completedSessionId = createId('session');
    const activeSessionId = createId('session');
    const completedSessionExerciseId = createId('session-exercise');
    const activeSessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId,
      name: 'Päev 1',
      notes: '',
      sortOrder: 0,
      isArchived: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.dayExercises.add({
      id: dayExerciseId,
      workoutDayId: dayId,
      exerciseId: createId('exercise'),
      sortOrder: 0,
      targetSets: 3,
      successesRequired: 2,
      repMode: 'range',
      targetRepsMin: 10,
      targetRepsMax: 15,
      currentWeight: 50,
      weightStep: 5,
      restSeconds: 90,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await db.sessions.bulkAdd([
      {
        id: completedSessionId,
        workoutDayId: dayId,
        performedAt: timestamp,
        status: 'completed',
        createdAt: timestamp,
        updatedAt: timestamp,
      },
      {
        id: activeSessionId,
        workoutDayId: dayId,
        performedAt: timestamp,
        status: 'active',
        createdAt: timestamp,
        updatedAt: timestamp,
      },
    ]);

    await db.sessionExercises.bulkAdd([
      {
        id: completedSessionExerciseId,
        workoutSessionId: completedSessionId,
        dayExerciseId,
        exerciseName: 'Chest Press',
        machineNumber: '12',
        targetSets: 3,
        successesRequired: 2,
        repMode: 'range',
        targetRepsMin: 10,
        targetRepsMax: 15,
        currentWeight: 45,
        weightStep: 5,
        orderIndex: 0,
      },
      {
        id: activeSessionExerciseId,
        workoutSessionId: activeSessionId,
        dayExerciseId,
        exerciseName: 'Chest Press',
        machineNumber: '12',
        targetSets: 3,
        successesRequired: 2,
        repMode: 'range',
        targetRepsMin: 10,
        targetRepsMax: 15,
        currentWeight: 50,
        weightStep: 5,
        orderIndex: 0,
      },
    ]);

    await db.setResults.bulkAdd([
      {
        id: `${completedSessionExerciseId}-1`,
        workoutSessionExerciseId: completedSessionExerciseId,
        setNumber: 1,
        status: 'success',
        completedReps: 15,
        usedWeight: 45,
      },
      {
        id: `${completedSessionExerciseId}-2`,
        workoutSessionExerciseId: completedSessionExerciseId,
        setNumber: 2,
        status: 'success',
        completedReps: 15,
        usedWeight: 45,
      },
      {
        id: `${completedSessionExerciseId}-3`,
        workoutSessionExerciseId: completedSessionExerciseId,
        setNumber: 3,
        status: 'success',
        completedReps: 15,
        usedWeight: 45,
      },
    ]);

    render(<WorkoutPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /^Muuda sihti$/i }));
    await user.clear(screen.getByLabelText('Raskus (kg)'));
    await user.type(screen.getByLabelText('Raskus (kg)'), '45');
    await user.click(screen.getByRole('button', { name: 'Salvesta siht' }));
    await user.click(await screen.findByRole('button', { name: '15' }));
    await user.click(await screen.findByRole('button', { name: '15' }));
    await user.click(await screen.findByRole('button', { name: '15' }));
    await screen.findByText('Treening valmis');
    await holdToConfirm('Lõpeta treening');

    const nextTargetPanel = (await screen.findByText('Järgmine siht')).closest('.panel') as HTMLElement;
    expect(within(nextTargetPanel).getByText('3 x 10-15 x 50 kg')).toBeInTheDocument();

    await waitFor(async () => {
      expect((await db.dayExercises.get(dayExerciseId))?.currentWeight).toBe(50);
    });
  });

  it('bases the completed workout progression on recorded set weight when it differs from the session target', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const dayExerciseId = createId('day-exercise');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId, name: 'Päev 1', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp,
    });
    await db.dayExercises.add({
      id: dayExerciseId, workoutDayId: dayId, exerciseId: createId('exercise'), sortOrder: 0,
      targetSets: 3, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15,
      currentWeight: 50, weightStep: 5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp,
    });
    await db.sessions.add({
      id: sessionId, workoutDayId: dayId, performedAt: timestamp, status: 'active', createdAt: timestamp, updatedAt: timestamp,
    });
    await db.sessionExercises.add({
      id: sessionExerciseId, workoutSessionId: sessionId, dayExerciseId, exerciseName: 'Chest Press', machineNumber: '12',
      targetSets: 3, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15,
      currentWeight: 50, weightStep: 5, orderIndex: 0,
    });

    render(<WorkoutPage />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '15' }));
    await user.click(await screen.findByRole('button', { name: '15' }));
    await user.click(await screen.findByRole('button', { name: '15' }));

    await db.setResults.where('workoutSessionExerciseId').equals(sessionExerciseId).modify({ usedWeight: 45 });
    await screen.findByText('Treening valmis');
    await holdToConfirm('Lõpeta treening');

    const nextTargetPanel = (await screen.findByText('Järgmine siht')).closest('.panel') as HTMLElement;
    expect(within(nextTargetPanel).getByText('3 x 10-15 x 50 kg')).toBeInTheDocument();
    await waitFor(async () => {
      expect((await db.dayExercises.get(dayExerciseId))?.currentWeight).toBe(50);
    });
  });

  it('keeps the session target when completed work sets have mixed actual loads', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const dayExerciseId = createId('day-exercise');
    const sessionId = createId('session');
    const sessionExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId, name: 'Päev 1', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp,
    });
    await db.dayExercises.add({
      id: dayExerciseId, workoutDayId: dayId, exerciseId: createId('exercise'), sortOrder: 0,
      targetSets: 3, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15,
      currentWeight: 50, weightStep: 5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp,
    });
    await db.sessions.add({
      id: sessionId, workoutDayId: dayId, performedAt: timestamp, status: 'active', createdAt: timestamp, updatedAt: timestamp,
    });
    await db.sessionExercises.add({
      id: sessionExerciseId, workoutSessionId: sessionId, dayExerciseId, exerciseName: 'Chest Press', machineNumber: '12',
      targetSets: 3, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15,
      currentWeight: 50, weightStep: 5, orderIndex: 0,
    });

    render(<WorkoutPage />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '15' }));
    await user.click(await screen.findByRole('button', { name: '15' }));
    await user.click(await screen.findByRole('button', { name: '15' }));
    const activeResults = await db.setResults.where('workoutSessionExerciseId').equals(sessionExerciseId).sortBy('setNumber');
    await db.setResults.update(activeResults[2].id, { usedWeight: 45 });
    await screen.findByText('Treening valmis');
    await holdToConfirm('Lõpeta treening');

    const nextTargetPanel = (await screen.findByText('Järgmine siht')).closest('.panel') as HTMLElement;
    expect(within(nextTargetPanel).getByText('3 x 10-15 x 50 kg')).toBeInTheDocument();
    expect(screen.getByText(/Mitme tegeliku tööraskuse tõttu automaatset raskuse tõusu ei tehtud/)).toBeInTheDocument();
    await waitFor(async () => {
      expect((await db.dayExercises.get(dayExerciseId))?.currentWeight).toBe(50);
    });
  });

  it('does not count a mixed-load historical session toward the next consecutive-success advance', async () => {
    const timestamp = nowIso();
    const dayId = createId('day');
    const dayExerciseId = createId('day-exercise');
    const historicalSessionId = createId('session');
    const activeSessionId = createId('session');
    const historicalExerciseId = createId('session-exercise');
    const activeExerciseId = createId('session-exercise');

    await db.workoutDays.add({
      id: dayId, name: 'Päev 1', notes: '', sortOrder: 0, isArchived: false, createdAt: timestamp, updatedAt: timestamp,
    });
    await db.dayExercises.add({
      id: dayExerciseId, workoutDayId: dayId, exerciseId: createId('exercise'), sortOrder: 0,
      targetSets: 3, successesRequired: 2, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15,
      currentWeight: 80, weightStep: 2.5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp,
    });
    await db.sessions.bulkAdd([
      { id: historicalSessionId, workoutDayId: dayId, performedAt: '2026-01-01T10:00:00.000Z', status: 'completed', createdAt: timestamp, updatedAt: timestamp },
      { id: activeSessionId, workoutDayId: dayId, performedAt: timestamp, status: 'active', createdAt: timestamp, updatedAt: timestamp },
    ]);
    await db.sessionExercises.bulkAdd([
      {
        id: historicalExerciseId, workoutSessionId: historicalSessionId, dayExerciseId, exerciseName: 'Chest Press', machineNumber: '12',
        targetSets: 3, successesRequired: 2, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15,
        currentWeight: 80, weightStep: 2.5, orderIndex: 0,
      },
      {
        id: activeExerciseId, workoutSessionId: activeSessionId, dayExerciseId, exerciseName: 'Chest Press', machineNumber: '12',
        targetSets: 3, successesRequired: 2, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15,
        currentWeight: 80, weightStep: 2.5, orderIndex: 0,
      },
    ]);
    await db.setResults.bulkAdd([80, 80, 75].map((usedWeight, index) => ({
      id: `${historicalExerciseId}-${index + 1}`,
      workoutSessionExerciseId: historicalExerciseId,
      setNumber: index + 1,
      status: 'success' as const,
      completedReps: 15,
      usedWeight,
    })));

    render(<WorkoutPage />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '15' }));
    await user.click(await screen.findByRole('button', { name: '15' }));
    await user.click(await screen.findByRole('button', { name: '15' }));
    await screen.findByText('Treening valmis');
    await holdToConfirm('Lõpeta treening');

    const nextTargetHeading = await screen.findByText('Järgmine siht');
    const nextTargetPanel = nextTargetHeading.closest('.panel') as HTMLElement;
    expect(within(nextTargetPanel).getByText('3 x 10-15 x 80 kg')).toBeInTheDocument();
    await waitFor(async () => {
      expect((await db.dayExercises.get(dayExerciseId))?.currentWeight).toBe(80);
    });
  });
});
