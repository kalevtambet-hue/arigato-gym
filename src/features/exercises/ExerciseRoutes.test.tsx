import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { db } from '../../db/appDb';

const timestamp = '2026-08-02T12:00:00.000Z';

describe('exercise routes', () => {
  beforeEach(async () => {
    await db.transaction('rw', [db.exercises, db.dayExercises, db.sessions, db.sessionExercises, db.setResults], async () => {
      await db.dayExercises.clear();
      await db.exercises.clear();
      await db.sessions.clear();
      await db.sessionExercises.clear();
      await db.setResults.clear();
    });
  });

  afterEach(cleanup);

  it('searches the dedicated exercise list and links each result to its detail route', async () => {
    await db.exercises.bulkAdd([
      { id: 'chest', name: 'Chest Press', machineNumber: '12', notes: '', createdAt: timestamp, updatedAt: timestamp },
      { id: 'leg', name: 'Leg Press', machineNumber: '17', notes: '', createdAt: timestamp, updatedAt: timestamp },
    ]);

    render(<MemoryRouter initialEntries={['/harjutused']}><App /></MemoryRouter>);
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Otsi harjutust'), 'chest');

    expect(screen.getByRole('link', { name: /Chest Press/ })).toHaveAttribute('href', '/harjutused/chest');
    expect(screen.queryByRole('link', { name: /Leg Press/ })).not.toBeInTheDocument();
  });

  it('shows the exercise details, edits it, and links to its history', async () => {
    await db.exercises.add({
      id: 'leg', name: 'Leg Press', machineNumber: '17', notes: 'Kontrolli sügavust', createdAt: timestamp, updatedAt: timestamp,
    });

    render(<MemoryRouter initialEntries={['/harjutused/leg']}><App /></MemoryRouter>);
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'Leg Press' })).toBeInTheDocument();
    expect(screen.getByText('Masin #17')).toBeInTheDocument();
    expect(screen.getByText('Kontrolli sügavust')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Vaata ajalugu' })).toHaveAttribute('href', '/ajalugu?exerciseId=leg');

    await user.click(screen.getByRole('button', { name: 'Muuda harjutust' }));
    await user.clear(screen.getByLabelText('Harjutuse nimi'));
    await user.type(screen.getByLabelText('Harjutuse nimi'), 'Hack Squat');
    await user.click(screen.getByRole('button', { name: 'Salvesta harjutus' }));

    expect(await screen.findByRole('heading', { name: 'Hack Squat' })).toBeInTheDocument();
  });

  it('shows the latest completed result beside the next target', async () => {
    await db.exercises.add({
      id: 'detail-summary', name: 'Leg Press', machineNumber: '17', notes: '', createdAt: timestamp, updatedAt: timestamp,
    });
    await db.dayExercises.add({
      id: 'detail-plan', workoutDayId: 'day-1', exerciseId: 'detail-summary', sortOrder: 0, targetSets: 3,
      successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 65,
      weightStep: 5, restSeconds: 60, createdAt: timestamp, updatedAt: timestamp,
    });
    await db.sessions.add({
      id: 'detail-session', workoutDayId: 'day-1', performedAt: timestamp, status: 'completed', createdAt: timestamp, updatedAt: timestamp,
    });
    await db.sessionExercises.add({
      id: 'detail-session-exercise', workoutSessionId: 'detail-session', dayExerciseId: 'detail-plan', exerciseId: 'detail-summary',
      exerciseName: 'Leg Press', machineNumber: '17', targetSets: 3, successesRequired: 1, repMode: 'range',
      targetRepsMin: 10, targetRepsMax: 15, currentWeight: 60, weightStep: 5, orderIndex: 0,
    });
    await db.setResults.bulkAdd([1, 2, 3].map((setNumber) => ({
      id: `detail-session-exercise-${setNumber}`, workoutSessionExerciseId: 'detail-session-exercise', setNumber,
      status: 'success' as const, completedReps: 15, usedWeight: 60,
    })));

    render(<MemoryRouter initialEntries={['/harjutused/detail-summary']}><App /></MemoryRouter>);

    expect(await screen.findByText('Viimane: 60 kg · 3/3 tehtud')).toBeInTheDocument();
    expect(screen.getByText('Järgmine siht: 3 × 10-15 x 65 kg')).toBeInTheDocument();
  });

  it('charts the estimated 1RM per workout and switches to other metrics', async () => {
    await db.exercises.add({ id: 'bench', name: 'Bench Press', machineNumber: '', notes: '', createdAt: timestamp, updatedAt: timestamp });
    const workouts = [
      { id: 'bench-1', performedAt: '2026-11-02T10:00:00.000Z', weight: 60, reps: 10 },
      { id: 'bench-2', performedAt: '2026-11-09T10:00:00.000Z', weight: 65, reps: 8 },
    ];
    for (const workout of workouts) {
      await db.sessions.add({ id: workout.id, workoutDayId: 'day-1', performedAt: workout.performedAt, status: 'completed', createdAt: timestamp, updatedAt: timestamp });
      await db.sessionExercises.add({
        id: `${workout.id}-exercise`, workoutSessionId: workout.id, dayExerciseId: 'bench-plan', exerciseId: 'bench', exerciseName: 'Bench Press',
        machineNumber: '', targetSets: 1, successesRequired: 1, repMode: 'fixed', targetRepsMin: 8, targetRepsMax: 8, currentWeight: workout.weight, weightStep: 2.5, orderIndex: 0,
      });
      await db.setResults.add({ id: `${workout.id}-set`, workoutSessionExerciseId: `${workout.id}-exercise`, setNumber: 1, status: 'success', completedReps: workout.reps, usedWeight: workout.weight });
    }

    render(<MemoryRouter initialEntries={['/harjutused/bench']}><App /></MemoryRouter>);
    const user = userEvent.setup();

    const chart = await screen.findByRole('region', { name: 'Progressioon' });
    expect(within(chart).getByRole('img', { name: 'Hinnanguline 1RM treeningute kaupa' })).toBeInTheDocument();
    expect(within(chart).getByText('Parim: 82,3 kg')).toBeInTheDocument();

    await user.click(within(chart).getByRole('button', { name: 'Maht' }));
    expect(within(chart).getByText('Parim: 600 kg')).toBeInTheDocument();
    expect(within(chart).getByRole('cell', { name: '520 kg' })).toBeInTheDocument();
  });

  it('explains the empty progression chart before the first workout', async () => {
    await db.exercises.add({ id: 'new', name: 'Row', machineNumber: '', notes: '', createdAt: timestamp, updatedAt: timestamp });

    render(<MemoryRouter initialEntries={['/harjutused/new']}><App /></MemoryRouter>);

    expect(await screen.findByText('Graafik tekib pärast esimest lõpetatud treeningut selle harjutusega.')).toBeInTheDocument();
  });

  it('handles an unknown exercise route safely', async () => {
    render(<MemoryRouter initialEntries={['/harjutused/puudub']}><App /></MemoryRouter>);

    expect(await screen.findByText('Harjutust ei leitud.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tagasi harjutuste juurde' })).toHaveAttribute('href', '/harjutused');
  });

  it('deletes an exercise and its workout-day assignments from its detail page', async () => {
    await db.exercises.add({ id: 'leg', name: 'Leg Press', machineNumber: '17', notes: '', createdAt: timestamp, updatedAt: timestamp });
    await db.dayExercises.add({ id: 'assignment', workoutDayId: 'day', exerciseId: 'leg', sortOrder: 0, targetSets: 3, successesRequired: 1, repMode: 'range', targetRepsMin: 10, targetRepsMax: 15, currentWeight: 100, weightStep: 5, restSeconds: 60, createdAt: timestamp, updatedAt: timestamp });
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    render(<MemoryRouter initialEntries={['/harjutused/leg']}><App /></MemoryRouter>);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Kustuta harjutus' }));

    expect(await screen.findByText('Sul pole veel harjutusi.')).toBeInTheDocument();
    expect(await db.dayExercises.count()).toBe(0);
  });

  it('keeps an exercise when its named deletion confirmation is cancelled', async () => {
    await db.exercises.add({ id: 'leg', name: 'Leg Press', machineNumber: '17', notes: '', createdAt: timestamp, updatedAt: timestamp });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    render(<MemoryRouter initialEntries={['/harjutused/leg']}><App /></MemoryRouter>);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Kustuta harjutus' }));

    expect(confirm).toHaveBeenCalledWith('Kustutada harjutus "Leg Press"?');
    expect(await db.exercises.get('leg')).toBeTruthy();
  });
});
