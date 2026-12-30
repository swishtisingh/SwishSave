import { formatCompactINR, formatINR } from '@/domain/money';
import { cx } from './cx';

export interface TrendPoint {
  key: string;
  label: string;
  income: number;
  spending: number;
}

/** Rounds up to 1, 2 or 5 times a power of ten, so gridlines land on clean values. */
function niceMax(value: number): number {
  if (value <= 0) return 100_00;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 5, 10].map((step) => step * power).find((candidate) => candidate >= value)!;
}

/** Income and spending side by side for each month. Tap or focus a month to select it. */
export function TrendChart({
  points,
  selected,
  onSelect,
}: {
  points: TrendPoint[];
  selected: string;
  onSelect: (key: string) => void;
}) {
  const max = niceMax(Math.max(...points.flatMap((p) => [p.income, p.spending])));
  const height = (value: number) => `${(Math.max(0, value) / max) * 100}%`;
  return (
    <figure>
      <figcaption className="mb-3 flex gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-sm bg-chart-in" /> Income
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-sm bg-chart-out" /> Spending
        </span>
      </figcaption>
      <div className="relative ml-11">
        {[1, 0.5, 0].map((step) => (
          <div
            key={step}
            aria-hidden
            className="absolute inset-x-0 border-t border-line"
            style={{ top: `${(1 - step) * 10}rem` }}
          >
            <span className="absolute -left-11 w-9 -translate-y-1/2 text-right text-[0.625rem] text-muted tabular-nums">
              {formatCompactINR(max * step)}
            </span>
          </div>
        ))}
        <div className="relative grid auto-cols-fr grid-flow-col">
          {points.map((point) => (
            <button
              key={point.key}
              type="button"
              aria-pressed={point.key === selected}
              aria-label={`${point.label}: income ${formatINR(point.income)}, spending ${formatINR(point.spending)}`}
              title={`Income ${formatINR(point.income)}, spending ${formatINR(point.spending)}`}
              onClick={() => onSelect(point.key)}
              className="group"
            >
              <span
                className={cx(
                  'flex h-40 items-end justify-center gap-0.5 transition-opacity',
                  point.key !== selected && 'opacity-60 group-hover:opacity-100',
                )}
              >
                <span
                  className="w-3 rounded-t-sm bg-chart-in transition-[height] duration-500"
                  style={{ height: height(point.income) }}
                />
                <span
                  className="w-3 rounded-t-sm bg-chart-out transition-[height] duration-500"
                  style={{ height: height(point.spending) }}
                />
              </span>
              <span
                className={cx(
                  'mt-1.5 inline-block rounded-full px-2 py-1 text-xs',
                  point.key === selected ? 'bg-sage-soft font-bold text-primary' : 'text-muted',
                )}
              >
                {point.label}
              </span>
            </button>
          ))}
        </div>
      </div>
    </figure>
  );
}

/** One hue, longest first, each bar labelled with its own amount. */
export function BarList({ rows }: { rows: { key: string; label: string; value: number }[] }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li key={row.key}>
          <div className="mb-1 flex justify-between gap-3 text-sm">
            <span>{row.label}</span>
            <span className="font-medium tabular-nums">{formatINR(row.value)}</span>
          </div>
          <div aria-hidden className="h-2">
            <div
              className="h-full rounded-r-sm bg-chart-in transition-[width] duration-500"
              style={{ width: `${(Math.max(0, row.value) / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
