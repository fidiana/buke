import { num } from './format';
import { StarChart } from './StarChart';
import type { DayTotal, Goals } from './types';

const ROWS: { key: keyof Goals; label: string; step: number; unit: string }[] = [
  { key: 'calories', label: 'Calories', step: 50, unit: '' },
  { key: 'protein', label: 'Protein', step: 5, unit: ' g' },
  { key: 'fat', label: 'Fat', step: 5, unit: ' g' },
  { key: 'carbs', label: 'Carbs', step: 5, unit: ' g' },
];

interface Props {
  goals: Goals;
  onGoalsChange: (goals: Goals) => void;
  /** Seven days, oldest first, today last. */
  days: DayTotal[];
  weight: { now: string; before: string };
}

export function GoalsPage({ goals, onGoalsChange, days, weight }: Props) {
  const past = days.slice(-7, -1);
  const average = past.length ? past.reduce((sum, day) => sum + day.calories, 0) / past.length : 0;

  return (
    <div className="bk-goals">
      <StarChart days={days} goal={goals.calories} />
      <div className="bk-goal-rows">
        {ROWS.map(({ key, label, step, unit }) => (
          <div key={key} className="bk-goal">
            <span>{label}</span>
            <button
              type="button"
              className="bk-step"
              aria-label={`Lower ${label}`}
              onClick={() => onGoalsChange({ ...goals, [key]: Math.max(step, goals[key] - step) })}
            >
              <span className="bk-step-box bk-minus" />
            </button>
            <span className="bk-goal-value">
              {num(goals[key])}
              {unit}
            </span>
            <button
              type="button"
              className="bk-step"
              aria-label={`Raise ${label}`}
              onClick={() => onGoalsChange({ ...goals, [key]: goals[key] + step })}
            >
              <span className="bk-step-box bk-plus" />
            </button>
          </div>
        ))}
        <div className="bk-stat">
          <span>Average, last {past.length === 6 ? 'six' : past.length} days</span>
          <span className="bk-goal-value">{num(average)}</span>
        </div>
        <div className="bk-stat bk-weight">
          <span>
            Weight
            <span>{weight.before}</span>
          </span>
          <span className="bk-goal-value">{weight.now}</span>
        </div>
      </div>
    </div>
  );
}
