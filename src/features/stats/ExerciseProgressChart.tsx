import { useState } from 'react';
import { StatChart, type ChartPoint } from '../../components/StatChart';
import { E1RM_MAX_REPS, formatKg, type ExerciseSessionPoint } from '../../domain/strengthStats';

type Metric = 'e1rm' | 'weight' | 'reps' | 'volume';

const metricLabels: Record<Metric, string> = {
  e1rm: 'Hinnanguline 1RM',
  weight: 'Raskus',
  reps: 'Kordused',
  volume: 'Maht',
};

function formatShortDate(iso: string) {
  const date = new Date(iso);
  return `${date.getDate()}.${date.getMonth() + 1}`;
}

function formatLongDate(iso: string) {
  const date = new Date(iso);
  return `${date.getDate()}.${date.getMonth() + 1}.${date.getFullYear()}`;
}

function formatReps(value: number) {
  return `${Math.round(value)} kordust`;
}

function metricValue(point: ExerciseSessionPoint, metric: Metric) {
  if (metric === 'e1rm') return point.bestE1rm;
  if (metric === 'weight') return point.topWeight;
  if (metric === 'reps') return point.bestReps;
  return point.volume;
}

function availableMetrics(series: readonly ExerciseSessionPoint[]): Metric[] {
  const metrics: Metric[] = [];
  if (series.some((point) => point.bestE1rm != null)) metrics.push('e1rm');
  if (series.some((point) => point.topWeight > 0)) metrics.push('weight');
  metrics.push('reps');
  if (series.some((point) => point.volume > 0)) metrics.push('volume');
  return metrics;
}

export function ExerciseProgressChart({ series }: { series: readonly ExerciseSessionPoint[] }) {
  const metrics = availableMetrics(series);
  const [chosen, setChosen] = useState<Metric | null>(null);
  const metric = chosen && metrics.includes(chosen) ? chosen : metrics[0];
  const format = metric === 'reps' ? formatReps : formatKg;

  if (series.length === 0) {
    return (
      <section className="panel stat-panel" aria-label="Progressioon">
        <h3>Progressioon</h3>
        <p className="empty-copy">Graafik tekib pärast esimest lõpetatud treeningut selle harjutusega.</p>
      </section>
    );
  }

  const points: ChartPoint[] = series.flatMap((point) => {
    const value = metricValue(point, metric);
    if (value == null) return [];
    return [{
      key: point.sessionId,
      label: formatShortDate(point.performedAt),
      value,
      description: `${formatLongDate(point.performedAt)} · ${point.setCount} seeriat`,
    }];
  });
  const best = points.reduce((max, point) => Math.max(max, point.value), 0);

  return (
    <section className="panel stat-panel" aria-label="Progressioon">
      <div className="stat-panel-header">
        <h3>Progressioon</h3>
        <span className="stat-panel-best">{`Parim: ${format(best)}`}</span>
      </div>
      <div className="segmented-control" role="group" aria-label="Näitaja">
        {metrics.map((item) => (
          <button
            key={item}
            type="button"
            className={item === metric ? 'tab-chip active' : 'tab-chip'}
            aria-pressed={item === metric}
            onClick={() => setChosen(item)}
          >
            {metricLabels[item]}
          </button>
        ))}
      </div>
      <StatChart kind="line" points={points} title={`${metricLabels[metric]} treeningute kaupa`} formatValue={format} />
      <p className="stat-footnote">
        {metric === 'e1rm'
          ? `Hinnang Epley valemiga treeningu parimast seeriast; üle ${E1RM_MAX_REPS} korduse seeriaid ei arvestata.`
          : metric === 'volume'
            ? 'Maht = kordused × raskus kõigis tööseeriates. Kehakaaluga seeriad annavad 0 kg.'
            : metric === 'weight' ? 'Treeningu suurim raskus ühes tööseerias.' : 'Treeningu parim seeria kordustes.'}
      </p>
      <details className="stat-table-toggle">
        <summary>Näita tabelina</summary>
        <table className="stat-table">
          <thead><tr><th scope="col">Kuupäev</th><th scope="col">{metricLabels[metric]}</th></tr></thead>
          <tbody>
            {[...points].reverse().map((point) => (
              <tr key={point.key}><td>{point.description.split(' · ')[0]}</td><td>{format(point.value)}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
