import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../../App';
import { db } from '../../db/appDb';

function weeksAgo(weeks: number) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - weeks * 7);
  return date.toISOString();
}

describe('AchievementsPage', () => {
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

    expect(await screen.findByRole('link', { name: /Saavutused/ })).toHaveAttribute('href', '/saavutused');
  });

  it('shows unlocked and locked badges from local history', async () => {
    for (let week = 0; week < 4; week += 1) {
      const performedAt = weeksAgo(week);
      await db.sessions.add({ id: `s${week}`, workoutDayId: 'day', performedAt, status: 'completed', createdAt: performedAt, updatedAt: performedAt });
    }
    await db.sessions.add({ id: 'aborted', workoutDayId: 'day', performedAt: weeksAgo(5), status: 'aborted', createdAt: weeksAgo(5), updatedAt: weeksAgo(5) });

    render(<MemoryRouter initialEntries={['/saavutused']}><App /></MemoryRouter>);

    const summary = await screen.findByRole('region', { name: 'Kokkuvõte' });
    expect(summary).toHaveTextContent('4treeningut');
    expect(summary).toHaveTextContent('4nädalat järjest praegu');

    const first = screen.getByTestId('achievement-workouts-1');
    expect(first).toHaveClass('achieved');
    expect(first).toHaveTextContent('Saavutatud');
    expect(screen.getByTestId('achievement-week-streak-4')).toHaveClass('achieved');

    const ten = screen.getByTestId('achievement-workouts-10');
    expect(ten).toHaveClass('locked');
    expect(within(ten).getByText('4 / 10')).toBeInTheDocument();
    expect(screen.getByText('Avatud 2 / 18 märki.')).toBeInTheDocument();
  });
});
