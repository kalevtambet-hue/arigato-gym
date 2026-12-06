import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { StatChart, type ChartPoint } from '../../components/StatChart';
import { db } from '../../db/appDb';
import {
  collectLoggedSets,
  formatKg,
  nextPeriodStart,
  volumeByExercise,
  volumeByPeriod,
  type VolumePeriod,
} from '../../domain/strengthStats';

const periodCounts: Record<VolumePeriod, number> = { week: 8, month: 6 };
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
  const [period, setPeriod] = useState<VolumePeriod>('week');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  if (sets === undefined) return null;

  const buckets = volumeByPeriod(sets, period, periodCounts[period]);
  const selected = buckets.find((bucket) => bucket.key === selectedKey) ?? buckets[buckets.length - 1];
  const exercises = volumeByExercise(sets, selected.start, nextPeriodStart(selected.start, period));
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
                {(['week', 'month'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={item === period ? 'tab-chip active' : 'tab-chip'}
                    aria-pressed={item === period}
                    onClick={() => { setPeriod(item); setSelectedKey(null); }}
                  >
                    {item === 'week' ? 'Nädal' : 'Kuu'}
                  </button>
                ))}
              </div>
            </div>
            <StatChart
              kind="bar"
              points={points}
              title={period === 'week' ? 'Tonnaaž nädalate kaupa' : 'Tonnaaž kuude kaupa'}
              formatValue={formatTonnage}
              selectedKey={selected.key}
              onSelect={setSelectedKey}
            />
            <p className="stat-footnote">Maht = kordused × raskus kõigis lõpetatud treeningute tööseeriates. Soojendused, ajapõhised harjutused ja kehakaaluga seeriad (0 kg) mahtu ei lisa. Vali tulp, et näha selle perioodi harjutusi.</p>
          </section>

          <section className="panel stat-panel" aria-label="Maht harjutuse kaupa">
            <div className="stat-panel-header">
              <h3>Harjutuste kaupa</h3>
              <span className="stat-panel-best">{periodDescription(selected.start, period)}</span>
            </div>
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
