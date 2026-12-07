import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { StatChart, type ChartPoint } from '../../components/StatChart';
import { db } from '../../db/appDb';
import {
  collectLoggedSets,
  formatKg,
  monthsSinceFirstSet,
  nextPeriodStart,
  volumeByExercise,
  volumeByPeriod,
  volumeTotals,
  type VolumePeriod,
} from '../../domain/strengthStats';

type AnalysisRange = VolumePeriod | 'all';

const periodCounts: Record<VolumePeriod, number> = { week: 8, month: 6 };
const rangeLabels: Record<AnalysisRange, string> = { week: 'Nädal', month: 'Kuu', all: 'Kõik' };
const chartTitles: Record<AnalysisRange, string> = {
  week: 'Tonnaaž nädalate kaupa',
  month: 'Tonnaaž kuude kaupa',
  all: 'Tonnaaž kuude kaupa kogu ajaloo jooksul',
};
const monthNames = ['jaan', 'veebr', 'märts', 'apr', 'mai', 'juuni', 'juuli', 'aug', 'sept', 'okt', 'nov', 'dets'];

function formatTonnage(value: number) {
  return value >= 10000 ? `${String(Math.round(value / 100) / 10).replace('.', ',')} t` : formatKg(Math.round(value));
}

function periodLabel(start: Date, period: VolumePeriod) {
  if (period === 'month') return monthNames[start.getMonth()];
  return `${start.getDate()}.${start.getMonth() + 1}`;
}

function periodDescription(start: Date, period: VolumePeriod) {
  if (period === 'month') return `${monthNames[start.getMonth()]} ${start.getFullYear()}`;
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  return `${start.getDate()}.${start.getMonth() + 1}–${end.getDate()}.${end.getMonth() + 1}.${end.getFullYear()}`;
}

export function AnalysisPage() {
  const sets = useLiveQuery(async () => {
    const [sessions, sessionExercises, setResults, dayExercises] = await Promise.all([
      db.sessions.toArray(),
      db.sessionExercises.toArray(),
      db.setResults.toArray(),
      db.dayExercises.toArray(),
    ]);
    return collectLoggedSets({ sessions, sessionExercises, setResults, dayExercises });
  }, []);
  const [range, setRange] = useState<AnalysisRange>('week');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  if (sets === undefined) return null;

  // "Kõik" shows every month since the first logged set; the exercise list then
  // covers the whole history until a month is picked.
  const period: VolumePeriod = range === 'week' ? 'week' : 'month';
  const count = range === 'all' ? monthsSinceFirstSet(sets) : periodCounts[range];
  const buckets = volumeByPeriod(sets, period, count);
  const pickedBucket = buckets.find((bucket) => bucket.key === selectedKey);
  const selected = pickedBucket ?? buckets[buckets.length - 1];
  const showAllTime = range === 'all' && !pickedBucket;
  const exercises = showAllTime
    ? volumeByExercise(sets, new Date(0), new Date(8.64e15))
    : volumeByExercise(sets, selected.start, nextPeriodStart(selected.start, period));
  const totals = volumeTotals(sets);
  const maxExerciseVolume = Math.max(1, ...exercises.map((item) => item.volume));
  const points: ChartPoint[] = buckets.map((bucket) => ({
    key: bucket.key,
    label: periodLabel(bucket.start, period),
    value: bucket.volume,
    description: `${periodDescription(bucket.start, period)} · ${bucket.sessionCount} treeningut · ${bucket.setCount} seeriat`,
  }));

  return (
    <section className="page stack">
      <div className="section-header">
        <div>
          <p className="eyebrow">Statistika</p>
          <h2>Mahuanalüüs</h2>
        </div>
      </div>

      {sets.length === 0 ? (
        <p className="empty-card">Analüüs tekib pärast esimest lõpetatud treeningut.</p>
      ) : (
        <>
          <section className="panel stat-panel" aria-label="Maht perioodi kaupa">
            <div className="stat-panel-header">
              <h3>Tonnaaž</h3>
              <div className="segmented-control" role="group" aria-label="Periood">
                {(['week', 'month', 'all'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={item === range ? 'tab-chip active' : 'tab-chip'}
                    aria-pressed={item === range}
                    onClick={() => { setRange(item); setSelectedKey(null); }}
                  >
                    {rangeLabels[item]}
                  </button>
                ))}
              </div>
            </div>
            {range === 'all' ? (
              <p className="stat-total" data-testid="volume-all-time">
                Kokku <strong>{formatTonnage(totals.volume)}</strong>
                {` · ${totals.sessionCount} treeningut · ${totals.setCount} seeriat`}
              </p>
            ) : null}
            <StatChart
              kind="bar"
              points={points}
              title={chartTitles[range]}
              formatValue={formatTonnage}
              selectedKey={selected.key}
              onSelect={setSelectedKey}
            />
            <p className="stat-footnote">Maht = kordused × raskus kõigis lõpetatud treeningute tööseeriates. Soojendused, ajapõhised harjutused ja kehakaaluga seeriad (0 kg) mahtu ei lisa. Vali tulp, et näha selle perioodi harjutusi.</p>
          </section>

          <section className="panel stat-panel" aria-label="Maht harjutuse kaupa">
            <div className="stat-panel-header">
              <h3>Harjutuste kaupa</h3>
              <span className="stat-panel-best">{showAllTime ? 'Kogu ajalugu' : periodDescription(selected.start, period)}</span>
            </div>
            {range === 'all' && pickedBucket ? (
              <button type="button" className="secondary-button compact-button" onClick={() => setSelectedKey(null)}>
                Näita kogu ajalugu
              </button>
            ) : null}
            {exercises.length === 0 ? (
              <p className="empty-copy">Sel perioodil treeninguid polnud.</p>
            ) : (
              <ul className="volume-list">
                {exercises.map((item) => (
                  <li key={item.exerciseId} className="volume-row">
                    <div className="volume-row-text">
                      <Link to={`/harjutused/${encodeURIComponent(item.exerciseId)}`}>{item.exerciseName}</Link>
                      <span>{`${formatTonnage(item.volume)} · ${item.setCount} seeriat · ${item.reps} kordust`}</span>
                    </div>
                    <span className="volume-row-bar" aria-hidden="true">
                      <span style={{ width: `${(item.volume / maxExerciseVolume) * 100}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </section>
  );
}
