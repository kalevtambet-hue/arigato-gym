import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { db } from '../../db/appDb';
import { createInMemorySeed } from '../../db/repositories';
import { createId } from '../../lib/id';
import { setDefaultRestSeconds } from '../settings/restDuration';
import { canDuplicateDay } from './planDetail';

function nowIso() {
  return new Date().toISOString();
}

describe('workout plan routes', () => {
  beforeEach(async () => {
    await db.transaction(
      'rw',
      [db.setResults, db.sessionExercises, db.sessions, db.dayExercises, db.workoutDays, db.exercises],
      async () => {
        await db.setResults.clear();
        await db.sessionExercises.clear();
        await db.sessions.clear();
        await db.dayExercises.clear();
        await db.workoutDays.clear();
        await db.exercises.clear();
      },
    );
  });

  afterEach(cleanup);

  it('prevents duplication until the day exercise query has loaded', () => {
    expect(canDuplicateDay(undefined)).toBe(false);
    expect(canDuplicateDay([])).toBe(true);
  });

  it('saves circuit mode when creating a new workout day', async () => {
    render(<MemoryRouter initialEntries={['/kavad']}><App /></MemoryRouter>);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Lisa treeningpäev' }));
    await user.type(screen.getByLabelText('Päeva nimi'), 'Ring');
    await user.click(screen.getByLabelText('Ringtreening'));
    await user.click(screen.getByRole('button', { name: 'Salvesta päev' }));

    await waitFor(async () => {
      expect((await db.workoutDays.toArray()).find((day) => day.name === 'Ring')).toMatchObject({
        circuitMode: true,
      });
    });
  });

  it('lists workout days at /kavad and opens a selected day on its own route', async () => {
    const seed = createInMemorySeed();
    await db.workoutDays.bulkAdd(seed.workoutDays);

    render(<MemoryRouter initialEntries={['/kavad']}><App /></MemoryRouter>);
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'Kavad' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /^Päev 1/ })).toHaveAttribute('href', `/kavad/${seed.workoutDays[0].id}`);
    expect(screen.getByRole('button', { name: 'Lisa treeningpäev' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lisa harjutus' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /^Päev 1/ }));

    expect(await screen.findByRole('heading', { name: 'Päev 1' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tagasi kavade juurde' })).toHaveAttribute('href', '/kavad');
  });

  it('shows ordered compact rows and expands a selected target editor at /kavad/:dayId', async () => {
    const seed = createInMemorySeed();
    const timestamp = nowIso();
    const firstExerciseId = createId('exercise');
    const secondExerciseId = createId('exercise');

    await db.workoutDays.bulkAdd(seed.workoutDays);
    await db.exercises.bulkAdd([
      { id: firstExerciseId, name: 'Chest Press', machineNumber: '12', notes: '', createdAt: timestamp, updatedAt: timestamp },
      { id: secondExerciseId, name: 'Leg Press', machineNumber: '17', notes: '', createdAt: timestamp, updatedAt: timestamp },
    ]);
    await db.dayExercises.bulkAdd([
      { id: createId('day-exercise'), workoutDayId: seed.workoutDays[0].id, exerciseId: secondExerciseId, sortOrder: 1, targetSets: 4, successesRequired: 1, repMode: 'fixed', targetRepsMin: 8, targetRepsMax: 8, currentWeight: 100, weightStep: 5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp },
      { id: createId('day-exercise'), workoutDayId: seed.workoutDays[0].id, exerciseId: firstExerciseId, sortOrder: 0, targetSets: 3, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 60, weightStep: 5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp },
    ]);

    render(<MemoryRouter initialEntries={[`/kavad/${seed.workoutDays[0].id}`]}><App /></MemoryRouter>);
    const user = userEvent.setup();

    const rows = await screen.findAllByTestId('day-exercise-row');
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Chest Press'),
      expect.stringContaining('Leg Press'),
    ]);
    expect(rows[0]).toHaveTextContent('Masin #12');
    expect(rows[0]).toHaveTextContent('3 x 10-15 x 60 kg');
    expect(screen.queryByLabelText('Seeriate arv')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ava Chest Press' }));
    expect(await screen.findByLabelText('Seeriate arv')).toBeInTheDocument();
    expect(screen.getByLabelText('Sihi tüüp')).toHaveValue('range');
  });

  it('switches a day exercise to a record target without reps or success settings', async () => {
    const seed = createInMemorySeed();
    const timestamp = nowIso();
    const exerciseId = createId('exercise');
    const dayExerciseId = createId('day-exercise');
    await db.workoutDays.bulkAdd(seed.workoutDays);
    await db.exercises.add({ id: exerciseId, name: 'Sangpomm', machineNumber: '', notes: '', createdAt: timestamp, updatedAt: timestamp });
    await db.dayExercises.add({ id: dayExerciseId, workoutDayId: seed.workoutDays[0].id, exerciseId, sortOrder: 0, targetSets: 3, successesRequired: 1, repMode: 'fixed', targetRepsMin: 15, targetRepsMax: 15, currentWeight: 24, weightStep: 4, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp });

    render(<MemoryRouter initialEntries={[`/kavad/${seed.workoutDays[0].id}`]}><App /></MemoryRouter>);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Ava Sangpomm' }));
    await user.selectOptions(screen.getByLabelText('Sihi tüüp'), 'record');

    await waitFor(async () => expect((await db.dayExercises.get(dayExerciseId))?.repMode).toBe('record'));
    expect(await screen.findByText('3 x max kordused · 24 kg')).toBeInTheDocument();
    expect(screen.queryByLabelText('Kordused')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Õnnestumisi enne tõusu')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Raskus (kg)')).toHaveValue(24);
  });

  it('does not save a negative or zero set count from the day editor', async () => {
    const seed = createInMemorySeed();
    const timestamp = nowIso();
    const exerciseId = createId('exercise');
    const dayExerciseId = createId('day-exercise');
    await db.workoutDays.bulkAdd(seed.workoutDays);
    await db.exercises.add({ id: exerciseId, name: 'Sangpomm', machineNumber: '', notes: '', createdAt: timestamp, updatedAt: timestamp });
    await db.dayExercises.add({ id: dayExerciseId, workoutDayId: seed.workoutDays[0].id, exerciseId, sortOrder: 0, targetSets: 3, successesRequired: 1, repMode: 'record', targetRepsMin: 10, targetRepsMax: 10, currentWeight: 40, weightStep: 4, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp });

    render(<MemoryRouter initialEntries={[`/kavad/${seed.workoutDays[0].id}`]}><App /></MemoryRouter>);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Ava Sangpomm' }));
    const setsInput = screen.getByLabelText('Seeriate arv');

    await user.clear(setsInput);
    await user.type(setsInput, '-6');
    expect(await screen.findByText('Väärtus peab olema vähemalt 1.')).toBeInTheDocument();
    await user.clear(setsInput);
    await user.type(setsInput, '0');
    await user.tab();

    expect((await db.dayExercises.get(dayExerciseId))?.targetSets).toBe(3);
    expect(setsInput).toHaveValue(3);
  });

  it('reorders exercises from the day edit view', async () => {
    const seed = createInMemorySeed();
    const timestamp = nowIso();
    const firstExerciseId = createId('exercise');
    const secondExerciseId = createId('exercise');
    await db.workoutDays.bulkAdd(seed.workoutDays);
    await db.exercises.bulkAdd([
      { id: firstExerciseId, name: 'Chest Press', machineNumber: '12', notes: '', createdAt: timestamp, updatedAt: timestamp },
      { id: secondExerciseId, name: 'Leg Press', machineNumber: '17', notes: '', createdAt: timestamp, updatedAt: timestamp },
    ]);
    await db.dayExercises.bulkAdd([
      { id: createId('day-exercise'), workoutDayId: seed.workoutDays[0].id, exerciseId: firstExerciseId, sortOrder: 0, targetSets: 3, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 60, weightStep: 5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp },
      { id: createId('day-exercise'), workoutDayId: seed.workoutDays[0].id, exerciseId: secondExerciseId, sortOrder: 1, targetSets: 3, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 100, weightStep: 5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp },
    ]);

    render(<MemoryRouter initialEntries={[`/kavad/${seed.workoutDays[0].id}`]}><App /></MemoryRouter>);
    const user = userEvent.setup();

    expect(await screen.findByRole('button', { name: 'Tõsta Chest Press üles' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Tõsta Leg Press üles' }));

    await waitFor(async () => {
      const rows = await db.dayExercises.where('workoutDayId').equals(seed.workoutDays[0].id).sortBy('sortOrder');
      expect(rows.map((row) => row.exerciseId)).toEqual([secondExerciseId, firstExerciseId]);
    });
  });

  it('archives a workout day from its detail view', async () => {
    const seed = createInMemorySeed();
    await db.workoutDays.bulkAdd(seed.workoutDays);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<MemoryRouter initialEntries={[`/kavad/${seed.workoutDays[0].id}`]}><App /></MemoryRouter>);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Arhiveeri päev' }));

    await waitFor(async () => {
      expect((await db.workoutDays.get(seed.workoutDays[0].id))?.isArchived).toBe(true);
    });
    expect(screen.queryByRole('link', { name: /^Päev 1/ })).not.toBeInTheDocument();
  });

  it('keeps base exercise CRUD on the dedicated exercises route instead of /kavad', async () => {
    const seed = createInMemorySeed();
    const timestamp = nowIso();
    const exerciseId = createId('exercise');
    await db.workoutDays.bulkAdd(seed.workoutDays);
    await db.exercises.add({
      id: exerciseId, name: 'Leg Press', machineNumber: '17', notes: 'Jalad õla laiuselt',
      createdAt: timestamp, updatedAt: timestamp,
    });
    await db.dayExercises.add({
      id: createId('day-exercise'), workoutDayId: seed.workoutDays[0].id, exerciseId, sortOrder: 0,
      targetSets: 3, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15,
      currentWeight: 100, weightStep: 5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp,
    });
    render(<MemoryRouter initialEntries={['/kavad']}><App /></MemoryRouter>);

    expect(await screen.findByRole('heading', { name: 'Kavad' })).toBeInTheDocument();
    expect(screen.queryByText('Leg Press')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lisa harjutus' })).not.toBeInTheDocument();
  });

  it('shows a not-found state for an unknown workout day route', async () => {
    render(<MemoryRouter initialEntries={['/kavad/missing-day']}><App /></MemoryRouter>);

    expect(await screen.findByText('Treeningpäeva ei leitud.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tagasi kavade juurde' })).toHaveAttribute('href', '/kavad');
  });

  it('preserves existing rest seconds and applies the configured default to a newly added exercise', async () => {
    const seed = createInMemorySeed();
    const timestamp = nowIso();
    const existingExerciseId = createId('exercise');
    const newExerciseId = createId('exercise');
    const existingDayExerciseId = createId('day-exercise');
    setDefaultRestSeconds(75);
    await db.workoutDays.bulkAdd(seed.workoutDays);
    await db.exercises.bulkAdd([
      { id: existingExerciseId, name: 'Existing Exercise', machineNumber: '1', notes: '', createdAt: timestamp, updatedAt: timestamp },
      { id: newExerciseId, name: 'New Exercise', machineNumber: '2', notes: '', createdAt: timestamp, updatedAt: timestamp },
    ]);
    await db.dayExercises.add({
      id: existingDayExerciseId, workoutDayId: seed.workoutDays[0].id, exerciseId: existingExerciseId, sortOrder: 0,
      targetSets: 3, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15,
      currentWeight: 40, weightStep: 5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp,
    });

    render(<MemoryRouter initialEntries={[`/kavad/${seed.workoutDays[0].id}`]}><App /></MemoryRouter>);
    const user = userEvent.setup();
    await screen.findByTestId('day-exercise-row');
    await user.selectOptions(screen.getByLabelText('Vali harjutus'), newExerciseId);
    await user.click(screen.getByRole('button', { name: 'Lisa harjutus' }));

    await waitFor(async () => {
      const newRecord = (await db.dayExercises
        .where('workoutDayId')
        .equals(seed.workoutDays[0].id)
        .toArray())
        .find((record) => record.exerciseId === newExerciseId);
      expect(newRecord?.restSeconds).toBe(75);
    });
    expect((await db.dayExercises.get(existingDayExerciseId))?.restSeconds).toBe(90);
  });

  it('duplicates loaded exercise rows using only persisted day-exercise fields', async () => {
    const seed = createInMemorySeed();
    const timestamp = nowIso();
    const exerciseId = createId('exercise');
    const dayExerciseId = createId('day-exercise');
    await db.workoutDays.bulkAdd(seed.workoutDays);
    await db.exercises.add({ id: exerciseId, name: 'Chest Press', machineNumber: '12', notes: '', createdAt: timestamp, updatedAt: timestamp });
    await db.dayExercises.add({
      id: dayExerciseId, workoutDayId: seed.workoutDays[0].id, exerciseId, sortOrder: 0,
      targetSets: 3, successesRequired: 2, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15,
      currentWeight: 60, weightStep: 5, restSeconds: 90, createdAt: timestamp, updatedAt: timestamp,
    });

    render(<MemoryRouter initialEntries={[`/kavad/${seed.workoutDays[0].id}`]}><App /></MemoryRouter>);
    const user = userEvent.setup();
    await screen.findByTestId('day-exercise-row');
    const duplicate = screen.getByRole('button', { name: 'Duplikeeri päev' });
    expect(duplicate).toBeEnabled();
    await user.click(duplicate);

    await waitFor(async () => {
      expect((await db.workoutDays.toArray()).some((day) => day.name === 'Päev 1 koopia')).toBe(true);
    });
    const copiedDay = (await db.workoutDays.toArray()).find((day) => day.name === 'Päev 1 koopia');
    const copiedRow = (await db.dayExercises.where('workoutDayId').equals(copiedDay!.id).toArray())[0];
    expect(copiedRow).toMatchObject({
      exerciseId, sortOrder: 0, targetSets: 3, successesRequired: 2, repMode: 'range',
      targetRepsMin: 10, targetRepsMax: 15, currentWeight: 60, weightStep: 5, restSeconds: 90,
    });
    expect(copiedRow).not.toHaveProperty('exercise');
  });
});
