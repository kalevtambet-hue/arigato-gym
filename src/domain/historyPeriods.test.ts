import { describe, expect, it } from 'vitest';
import { groupByPeriod, historyPeriodLabel, isoWeekNumber } from './historyPeriods';

const at = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12).toISOString();

describe('historyPeriods', () => {
  it('computes ISO week numbers across year boundaries', () => {
    expect(isoWeekNumber(new Date(2026, 11, 7))).toBe(50);
    expect(isoWeekNumber(new Date(2027, 0, 1))).toBe(53);
    expect(isoWeekNumber(new Date(2027, 0, 4))).toBe(1);
  });

  it('labels weeks and months', () => {
    expect(historyPeriodLabel(new Date(2026, 10, 30), 'week')).toBe('Nädal 49 · 30.11–6.12.2026');
    expect(historyPeriodLabel(new Date(2026, 11, 1), 'month')).toBe('Detsember 2026');
  });

  it('groups items newest period first and keeps item order', () => {
    const items = [{ id: 'c', at: at(2026, 12, 7) }, { id: 'b', at: at(2026, 12, 6) }, { id: 'a', at: at(2026, 11, 30) }, { id: 'z', at: at(2026, 11, 2) }];

    const weeks = groupByPeriod(items, 'week', (item) => item.at);
    expect(weeks.map((group) => [group.key, group.items.map((item) => item.id)])).toEqual([
      ['2026-12-07', ['c']],
      ['2026-11-30', ['b', 'a']],
      ['2026-11-02', ['z']],
    ]);

    const months = groupByPeriod(items, 'month', (item) => item.at);
    expect(months.map((group) => [group.label, group.items.length])).toEqual([['Detsember 2026', 2], ['November 2026', 2]]);
  });
});
