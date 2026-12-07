import type { WorkoutSessionRecord } from '../db/types';
import { periodStart, type LoggedSet } from './strengthStats';

type AchievementSession = Pick<WorkoutSessionRecord, 'id' | 'performedAt' | 'status'>;

export type AchievementGroup = 'workouts' | 'weekStreak' | 'volume';

export type Achievement = {
  id: string;
  group: AchievementGroup;
  emoji: string;
  title: string;
  description: string;
  threshold: number;
  /** Current value of the measured quantity (best streak for streaks). */
  value: number;
  achieved: boolean;
  /** performedAt of the workout that unlocked the badge. */
  achievedAt: string | null;
};

export type AchievementStats = {
  workoutCount: number;
  /** Weeks in a row up to now with at least one workout; this week may still be empty. */
  currentWeekStreak: number;
  longestWeekStreak: number;
  /** Total tonnage in kg. */
  totalVolume: number;
};

type Definition = Pick<Achievement, 'id' | 'group' | 'emoji' | 'title' | 'description' | 'threshold'>;

function tonnes(kg: number) {
  return `${kg / 1000} t`;
}

const workoutThresholds = [1, 10, 25, 50, 100, 250, 500];
const streakThresholds: Array<[number, string]> = [
  [4, '4 nädalat järjest'],
  [8, '8 nädalat järjest'],
  [12, '12 nädalat järjest'],
  [26, 'Pool aastat järjest'],
  [52, 'Terve aasta järjest'],
];
const volumeThresholds = [1000, 10000, 50000, 100000, 500000, 1000000];

export const achievementDefinitions: readonly Definition[] = [
  ...workoutThresholds.map((threshold): Definition => ({
    id: `workouts-${threshold}`,
    group: 'workouts',
    emoji: threshold === 1 ? '🎯' : '💪',
    title: threshold === 1 ? 'Esimene treening' : `${threshold} treeningut`,
    description: threshold === 1 ? 'Lõpeta esimene treening.' : `Lõpeta kokku ${threshold} treeningut.`,
    threshold,
  })),
  ...streakThresholds.map(([threshold, title]): Definition => ({
    id: `week-streak-${threshold}`,
    group: 'weekStreak',
    emoji: '🔥',
    title,
    description: `Treeni ${threshold} nädalat järjest, vähemalt kord nädalas.`,
    threshold,
  })),
  ...volumeThresholds.map((threshold): Definition => ({
    id: `volume-${threshold}`,
    group: 'volume',
    emoji: '🏋️',
    title: `${tonnes(threshold)} tõstetud`,
    description: `Tõsta kokku ${tonnes(threshold)} (kordused × raskus).`,
    threshold,
  })),
];

function isFinished(session: AchievementSession) {
  return session.status === 'completed' || session.status === 'partial';
}

function weekKey(date: Date) {
  return periodStart(date, 'week').getTime();
}

function previousWeek(weekStart: number) {
  const date = new Date(weekStart);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - 7).getTime();
}

/**
 * Badges for consistency, derived from finished (completed or partial)
 * workouts and their logged sets. Nothing is stored: editing history changes
 * the result at once. `sets` should come from collectLoggedSets.
 */
export function deriveAchievements(
  sessions: readonly AchievementSession[],
  sets: readonly LoggedSet[],
  now: Date = new Date(),
): { stats: AchievementStats; achievements: Achievement[] } {
  const finished = sessions
    .filter(isFinished)
    .sort((left, right) => left.performedAt.localeCompare(right.performedAt) || left.id.localeCompare(right.id));
  const volumeBySession = new Map<string, number>();
  for (const set of sets) {
    volumeBySession.set(set.sessionId, (volumeBySession.get(set.sessionId) ?? 0) + set.reps * set.weight);
  }

  const unlockedAt = new Map<string, string>();
  const unlock = (group: AchievementGroup, value: number, performedAt: string) => {
    for (const definition of achievementDefinitions) {
      if (definition.group === group && value >= definition.threshold && !unlockedAt.has(definition.id)) {
        unlockedAt.set(definition.id, performedAt);
      }
    }
  };

  let workoutCount = 0;
  let totalVolume = 0;
  let streak = 0;
  let longestWeekStreak = 0;
  let lastWeek: number | null = null;
  for (const session of finished) {
    workoutCount += 1;
    totalVolume += volumeBySession.get(session.id) ?? 0;
    const week = weekKey(new Date(session.performedAt));
    if (lastWeek === null || (week !== lastWeek && previousWeek(week) !== lastWeek)) streak = 1;
    else if (week !== lastWeek) streak += 1;
    lastWeek = week;
    longestWeekStreak = Math.max(longestWeekStreak, streak);
    unlock('workouts', workoutCount, session.performedAt);
    unlock('weekStreak', streak, session.performedAt);
    unlock('volume', totalVolume, session.performedAt);
  }

  const thisWeek = weekKey(now);
  const currentWeekStreak = lastWeek !== null && (lastWeek === thisWeek || lastWeek === previousWeek(thisWeek)) ? streak : 0;
  const stats: AchievementStats = {
    workoutCount,
    currentWeekStreak,
    longestWeekStreak,
    totalVolume: Math.round(totalVolume * 10) / 10,
  };
  const values: Record<AchievementGroup, number> = {
    workouts: workoutCount,
    weekStreak: longestWeekStreak,
    volume: stats.totalVolume,
  };

  return {
    stats,
    achievements: achievementDefinitions.map((definition) => ({
      ...definition,
      value: values[definition.group],
      achieved: unlockedAt.has(definition.id),
      achievedAt: unlockedAt.get(definition.id) ?? null,
    })),
  };
}
