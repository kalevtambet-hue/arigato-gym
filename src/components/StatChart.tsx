import { useId, useState, type KeyboardEvent } from 'react';

export type ChartPoint = {
  key: string;
  /** Short axis label, e.g. "12.11". */
  label: string;
  value: number;
  /** Text shown when the point is selected, e.g. "12.11.2026 · 72,5 kg". */
  description: string;
};

type StatChartProps = {
  kind: 'line' | 'bar';
  points: readonly ChartPoint[];
  /** Accessible name of the chart. */
  title: string;
  formatValue: (value: number) => string;
  selectedKey?: string | null;
  onSelect?: (key: string) => void;
};

const WIDTH = 320;
const HEIGHT = 160;
const PAD = { top: 12, right: 12, bottom: 22, left: 44 };
const PLOT_W = WIDTH - PAD.left - PAD.right;
const PLOT_H = HEIGHT - PAD.top - PAD.bottom;

function niceMax(value: number) {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((candidate) => candidate * magnitude >= value) ?? 10;
  return step * magnitude;
}

/**
 * Small single-series SVG chart (line or bar). Points can be tapped, clicked or
 * stepped through with the arrow keys; the selected value is shown above the
 * plot. Kept dependency-free so the app stays fully offline.
 */
export function StatChart({ kind, points, title, formatValue, selectedKey, onSelect }: StatChartProps) {
  const titleId = useId();
  const [internalKey, setInternalKey] = useState<string | null>(null);
  const activeKey = selectedKey !== undefined ? selectedKey : internalKey;
  const foundIndex = points.findIndex((point) => point.key === activeKey);
  const resolvedIndex = foundIndex < 0 ? points.length - 1 : foundIndex;
  const active = points[resolvedIndex];

  function select(index: number) {
    const point = points[index];
    if (!point) return;
    setInternalKey(point.key);
    onSelect?.(point.key);
  }

  function handleKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (event.key === 'ArrowLeft') { event.preventDefault(); select(Math.max(0, resolvedIndex - 1)); }
    if (event.key === 'ArrowRight') { event.preventDefault(); select(Math.min(points.length - 1, resolvedIndex + 1)); }
  }

  if (points.length === 0) return null;

  const values = points.map((point) => point.value);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  // Bars start from zero; a line zooms in on its range so small gains stay visible.
  const yMin = kind === 'bar' ? 0 : Math.max(0, rawMin - Math.max((rawMax - rawMin) * 0.15, rawMax * 0.05));
  const yMax = kind === 'bar' ? niceMax(rawMax) : rawMax + Math.max((rawMax - rawMin) * 0.15, rawMax * 0.05, 1);
  const y = (value: number) => PAD.top + PLOT_H - ((value - yMin) / (yMax - yMin || 1)) * PLOT_H;
  const slot = PLOT_W / points.length;
  const x = (index: number) => kind === 'bar'
    ? PAD.left + slot * index + slot / 2
    : PAD.left + (points.length === 1 ? PLOT_W / 2 : (index / (points.length - 1)) * PLOT_W);
  const ticks = [yMin, (yMin + yMax) / 2, yMax];
  const labelEvery = Math.max(1, Math.ceil(points.length / 6));
  const linePath = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(point.value).toFixed(1)}`).join(' ');
  const barWidth = Math.max(4, Math.min(28, slot - 4));

  return (
    <figure className="stat-chart">
      <figcaption className="stat-chart-readout" aria-live="polite">
        <strong>{formatValue(active.value)}</strong>
        <span>{active.description}</span>
      </figcaption>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-labelledby={titleId}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        className="stat-chart-svg"
      >
        <title id={titleId}>{title}</title>
        {ticks.map((tick) => (
          <g key={tick}>
            <line className="stat-chart-grid" x1={PAD.left} x2={WIDTH - PAD.right} y1={y(tick)} y2={y(tick)} />
            <text className="stat-chart-axis" x={PAD.left - 6} y={y(tick)} textAnchor="end" dominantBaseline="middle">
              {formatValue(tick).replace(/ kg$/, '')}
            </text>
          </g>
        ))}
        {points.map((point, index) => (points.length - 1 - index) % labelEvery === 0 ? (
          <text key={`label-${point.key}`} className="stat-chart-axis" x={x(index)} y={HEIGHT - 6} textAnchor="middle">
            {point.label}
          </text>
        ) : null)}
        {kind === 'bar'
          ? points.map((point, index) => {
            const top = y(point.value);
            const height = Math.max(0, PAD.top + PLOT_H - top);
            return (
              <rect
                key={point.key}
                className={index === resolvedIndex ? 'stat-chart-bar active' : 'stat-chart-bar'}
                x={x(index) - barWidth / 2}
                y={top}
                width={barWidth}
                height={height}
                rx={Math.min(4, height / 2)}
              />
            );
          })
          : (
            <>
              <path className="stat-chart-line" d={linePath} />
              {points.map((point, index) => (
                <circle
                  key={point.key}
                  className={index === resolvedIndex ? 'stat-chart-dot active' : 'stat-chart-dot'}
                  cx={x(index)}
                  cy={y(point.value)}
                  r={index === resolvedIndex ? 5 : 3.5}
                />
              ))}
            </>
          )}
        {points.map((point, index) => (
          <rect
            key={`hit-${point.key}`}
            className="stat-chart-hit"
            x={kind === 'bar' ? x(index) - slot / 2 : x(index) - Math.max(slot, 12) / 2}
            y={PAD.top}
            width={kind === 'bar' ? slot : Math.max(slot, 12)}
            height={PLOT_H}
            onClick={() => select(index)}
            onPointerEnter={(event) => { if (event.pointerType === 'mouse') select(index); }}
          >
            <title>{point.description}</title>
          </rect>
        ))}
      </svg>
    </figure>
  );
}
