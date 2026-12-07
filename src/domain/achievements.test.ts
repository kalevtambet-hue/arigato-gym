import { describe, expect, it } from 'vitest';
import { deriveAchievements } from './achievements';
import type { LoggedSet } from './strengthStats';

function at(year: number, month: number, day: number) {
  return new Date(year, month - 1, day, 12).toISOString();
}

function session(id: string, performedAt: string, status: 'completed' | 'partial' | 'aborted' | 'active' = 'completed') {
  return { id, performedAt, status };
}

function set(sessionId: string, performedAt: string, reps: number, weight: number): LoggedSet {
  return { setResultId: `${sessionId}-${reps}-${weight}`, sessionId, performedAt, exerciseId: 'squat', exerciseName: 'Kükk', reps, weight, e1rm: null };
}

describe('deriveAchievements', () => {
  it('unlocks nothing without finished workouts', () => {
    const { stats, achievements } = deriveAchievements([session('a', at(2026, 12, 1), 'aborted')], [], new Date(2026, 11, 7));

    expect(stats).toEqual({ workoutCount: 0, currentWeekStreak: 0, longestWeekStreak: 0, totalVolume: 0 });
    expect(achievements.every((item) => !item.achieved)).toBe(true);
  });

  it('counts completed and partial workouts and dates the unlock', () => {
    const sessions = Array.from({ length: 10 }, (_, index) =>
      session(`s${index}`, at(2026, 11, 1 + index), index === 3 ? 'partial' : 'completed'));
    sessions.push(session('active', at(2026, 11, 20), 'active'));

    const { stats, achievements } = deriveAchievements(sessions, [], new Date(2026, 10, 20));

    expect(stats.workoutCount).toBe(10);
    expect(achievements.find((item) => item.id === 'workouts-1')).toMatchObject({ achieved: true, achievedAt: at(2026, 11, 1) });
    expect(achievements.find((item) => item.id === 'workouts-10')).toMatchObject({ achieved: true, achievedAt: at(2026, 11, 10) });
    expect(achievements.find((item) => item.id === 'workouts-25')).toMatchObject({ achieved: false, value: 10 });
  });

  it('counts consecutive Monday-to-Sunday weeks with a workout', () => {
    // Mondays: 2.11, 9.11, 16.11, 23.11; then a gap; then 14.12 week.
    const sessions = [
      session('a', at(2026, 11, 8)), // Sunday of week 2.11
      session('b', at(2026, 11, 9)),
      session('c', at(2026, 11, 11)),
      session('d', at(2026, 11, 20)),
      session('e', at(2026, 11, 23)),
    ];

    const result = deriveAchievements(sessions, [], new Date(2026, 11, 3));
    expect(result.stats.longestWeekStreak).toBe(4);
    expect(result.stats.currentWeekStreak).toBe(4);
    expect(result.achievements.find((item) => item.id === 'week-streak-4')).toMatchObject({ achieved: true, achievedAt: at(2026, 11, 23) });

    const later = deriveAchievements([...sessions, session('f', at(2026, 12, 15))], [], new Date(2026, 11, 16));
    expect(later.stats.longestWeekStreak).toBe(4);
    expect(later.stats.currentWeekStreak).toBe(1);
  });

  it('keeps the current streak alive until the week without a workout ends', () => {
    const sessions = [session('a', at(2026, 11, 23)), session('b', at(2026, 11, 30))];

    expect(deriveAchievements(sessions, [], new Date(2026, 11, 9)).stats.currentWeekStreak).toBe(2);
    expect(deriveAchievements(sessions, [], new Date(2026, 11, 14)).stats.currentWeekStreak).toBe(0);
  });

  it('sums tonnage of finished workouts', () => {
    const sessions = [session('a', at(2026, 11, 1)), session('b', at(2026, 11, 2))];
    const sets = [set('a', at(2026, 11, 1), 5, 100), set('b', at(2026, 11, 2), 10, 50)];

    const { stats, achievements } = deriveAchievements(sessions, sets, new Date(2026, 10, 3));

    expect(stats.totalVolume).toBe(1000);
    expect(achievements.find((item) => item.id === 'volume-1000')).toMatchObject({ achieved: true, achievedAt: at(2026, 11, 2) });
    expect(achievements.find((item) => item.id === 'volume-10000')?.achieved).toBe(false);
  });
});
