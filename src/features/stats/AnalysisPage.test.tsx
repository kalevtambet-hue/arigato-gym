import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../../App';
import { db } from '../../db/appDb';

function daysAgo(days: number) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - days);
  return date.toISOString();
}

async function addWorkout(id: string, performedAt: string, exercises: Array<{ exerciseId: string; name: string; weight: number; reps: number[] }>) {
  await db.sessions.add({ id, workoutDayId: 'day', performedAt, status: 'completed', createdAt: performedAt, updatedAt: performedAt });
  for (const [index, exercise] of exercises.entries()) {
    const sessionExerciseId = `${id}-${index}`;
    await db.sessionExercises.add({
      id: sessionExerciseId, workoutSessionId: id, dayExerciseId: `plan-${exercise.exerciseId}`, exerciseId: exercise.exerciseId,
      exerciseName: exercise.name, machineNumber: '', targetSets: exercise.reps.length, successesRequired: 1, repMode: 'fixed',
      targetRepsMin: 10, targetRepsMax: 10, currentWeight: exercise.weight, weightStep: 5, orderIndex: index,
    });
    await db.setResults.bulkAdd(exercise.reps.map((reps, setIndex) => ({
      id: `${sessionExerciseId}-${setIndex}`, workoutSessionExerciseId: sessionExerciseId, setNumber: setIndex + 1,
      status: 'success' as const, completedReps: reps, usedWeight: exercise.weight,
    })));
  }
}

describe('AnalysisPage', () => {
  beforeEach(async () => {
    await db.transaction('rw', [db.sessions, db.sessionExercises, db.setResults, db.dayExercises], async () => {
      await db.sessions.clear();
      await db.sessionExercises.clear();
      await db.setResults.clear();
      await db.dayExercises.clear();
    });
  });

  afterEach(cleanup);

  it('is reachable from the Veel page', async () => {
    render(<MemoryRouter initialEntries={['/rohkem']}><App /></MemoryRouter>);

    expect(await screen.findByRole('link', { name: /Mahuanalüüs/ })).toHaveAttribute('href', '/analuus');
  });

  it('explains the empty state', async () => {
    render(<MemoryRouter initialEntries={['/analuus']}><App /></MemoryRouter>);

    expect(await screen.findByText('Analüüs tekib pärast esimest lõpetatud treeningut.')).toBeInTheDocument();
  });

  it('shows this week\'s tonnage per exercise and switches to months', async () => {
    await addWorkout('today', daysAgo(0), [
      { exerciseId: 'squat', name: 'Kükk', weight: 100, reps: [5, 5] },
      { exerciseId: 'pullup', name: 'Lõuatõmme', weight: 0, reps: [8] },
    ]);
    await addWorkout('old', daysAgo(120), [{ exerciseId: 'bench', name: 'Surumine', weight: 50, reps: [10] }]);

    render(<MemoryRouter initialEntries={['/analuus']}><App /></MemoryRouter>);
    const user = userEvent.setup();

    const byExercise = await screen.findByRole('region', { name: 'Maht harjutuse kaupa' });
    const rows = within(byExercise).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Kükk1000 kg · 2 seeriat · 10 kordust');
    expect(within(rows[0]).getByRole('link', { name: 'Kükk' })).toHaveAttribute('href', '/harjutused/squat');
    expect(rows[1]).toHaveTextContent('Lõuatõmme0 kg · 1 seeriat · 8 kordust');
    expect(within(byExercise).queryByText('Surumine')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Kuu' }));
    expect(screen.getByRole('img', { name: 'Tonnaaž kuude kaupa' })).toBeInTheDocument();
    expect(within(byExercise).getAllByRole('listitem')[0]).toHaveTextContent('Kükk');
  });

  it('shows all-time totals with Kõik and lets a month narrow the list', async () => {
    await addWorkout('today', daysAgo(0), [{ exerciseId: 'squat', name: 'Kükk', weight: 100, reps: [5, 5] }]);
    await addWorkout('old', daysAgo(400), [{ exerciseId: 'bench', name: 'Surumine', weight: 50, reps: [10] }]);

    render(<MemoryRouter initialEntries={['/analuus']}><App /></MemoryRouter>);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Kõik' }));
    expect(screen.getByRole('img', { name: 'Tonnaaž kuude kaupa kogu ajaloo jooksul' })).toBeInTheDocument();
    expect(screen.getByTestId('volume-all-time')).toHaveTextContent('Kokku 1500 kg · 2 treeningut · 3 seeriat');
    const byExercise = screen.getByRole('region', { name: 'Maht harjutuse kaupa' });
    expect(within(byExercise).getByText('Kogu ajalugu')).toBeInTheDocument();
    expect(within(byExercise).getAllByRole('listitem').map((row) => within(row).getByRole('link').textContent)).toEqual(['Kükk', 'Surumine']);

    const svg = screen.getByRole('img', { name: 'Tonnaaž kuude kaupa kogu ajaloo jooksul' });
    svg.focus();
    await user.keyboard('{ArrowLeft}');
    expect(within(byExercise).queryByText('Kogu ajalugu')).not.toBeInTheDocument();
    await user.click(within(byExercise).getByRole('button', { name: 'Näita kogu ajalugu' }));
    expect(within(byExercise).getByText('Kogu ajalugu')).toBeInTheDocument();
  });
});
