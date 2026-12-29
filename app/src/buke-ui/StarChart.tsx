import { num } from './format';
import { sparkPeach, sparkWhite } from './icons';
import type { DayTotal } from './types';

const WIDTH = 304;
const x = (index: number) => 26 + index * 42;
const y = (calories: number) => Math.round(Math.max(40, Math.min(158, 180 - (calories - 500) * 0.075)));
const percent = (value: number) => `${(value / WIDTH) * 100}%`;

/** Calories for seven days, drawn as stars. The last day is today. */
export function StarChart({ days, goal }: { days: DayTotal[]; goal: number }) {
  const points = days.slice(-7).map((day, index) => ({ ...day, x: x(index), y: y(day.calories) }));
  const label = 'Calories per day: ' + points.map((p) => `${p.label} ${num(p.calories)}`).join(', ');

  return (
    <div className="bk-stars" role="img" aria-label={label}>
      <svg viewBox="0 0 304 232" preserveAspectRatio="none" aria-hidden="true">
        <path
          fill="var(--bk-violet)"
          d="M34 22h2v2h-2zM112 16h2v2h-2zM18 128h2v2h-2zM66 150h2v2h-2zM96 118h2v2h-2zM138 172h2v2h-2zM154 126h2v2h-2zM204 148h2v2h-2zM182 108h2v2h-2zM40 178h2v2h-2zM226 184h2v2h-2zM272 60h2v2h-2z"
        />
        <path
          fill="var(--bk-peach)"
          d="M48 124h3v3h-3zM122 142h3v3h-3zM174 168h3v3h-3zM216 116h3v3h-3zM84 180h3v3h-3zM276 24h3v3h-3zM20 32h3v3h-3z"
        />
        <path className="bk-stars-goal" d={`M10 ${y(goal)}h284`} />
        <path className="bk-stars-line" d={'M' + points.map((p) => `${p.x} ${p.y}`).join('L')} />
      </svg>
      {points.map((point, index) => {
        const last = index === points.length - 1;
        const left = percent(point.x);
        return (
          <div key={point.label}>
            <img src={last ? sparkPeach : sparkWhite} alt="" style={{ left, top: point.y - 11 }} />
            <span className="bk-stars-value" style={{ left, top: point.calories < goal ? point.y + 12 : point.y - 31 }}>
              {num(point.calories)}
            </span>
            <span className="bk-stars-day" data-today={last || undefined} style={{ left }}>
              {point.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}
