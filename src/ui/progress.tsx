import type { ReactNode } from 'react';
import { cx } from './cx';

const FILLS = { good: 'bg-primary', warn: 'bg-gold', danger: 'bg-danger' } as const;
export type ProgressTone = keyof typeof FILLS;

export function ProgressBar({
  percent,
  tone = 'good',
  label,
}: {
  percent: number;
  tone?: ProgressTone;
  label: string;
}) {
  const width = Math.min(100, Math.max(0, percent));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={width}
      aria-valuetext={`${percent}%`}
      className="h-2 overflow-hidden rounded-full bg-sunken"
    >
      <div
        className={cx('h-full rounded-full transition-[width] duration-500', FILLS[tone])}
        style={{ width: `${width}%` }}
      />
    </div>
  );
}

const STROKES = { good: 'stroke-primary', warn: 'stroke-gold', danger: 'stroke-danger' } as const;

export function ProgressRing({
  percent,
  tone = 'good',
  size = 96,
  label,
  children,
}: {
  percent: number;
  tone?: ProgressTone;
  size?: number;
  label: string;
  children?: ReactNode;
}) {
  const width = 9;
  const radius = (size - width) / 2;
  const length = 2 * Math.PI * radius;
  const shown = Math.min(100, Math.max(0, percent));
  return (
    <div
      role="img"
      aria-label={`${label}: ${percent}%`}
      className="relative grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="absolute inset-0 -rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={width}
          className="stroke-sunken"
        />
        {shown > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={width}
            strokeLinecap="round"
            strokeDasharray={length}
            strokeDashoffset={length * (1 - shown / 100)}
            className={cx('transition-[stroke-dashoffset] duration-700', STROKES[tone])}
          />
        )}
      </svg>
      <div className="relative text-center font-round text-lg font-bold">{children}</div>
    </div>
  );
}
