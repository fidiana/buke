import type { ReactNode } from 'react';
import { num, total } from './format';
import type { FoodEntry } from './types';

interface Props {
  foods: FoodEntry[];
  /** Called when a food is tapped. */
  onOpen: (food: FoodEntry) => void;
  /** Shown under the total. */
  action?: ReactNode;
}

/** The day's foods on a ruled notebook page, in the order they were logged. */
export function Food({ foods, onOpen, action }: Props) {
  return (
    <div className="bk-food">
      <div className="bk-food-list">
        <ul className="bk-notebook">
          {foods.map((food) => (
            <li key={food.id}>
              <button type="button" className="bk-note" onClick={() => onOpen(food)}>
                <span>
                  {food.name} <span className="bk-food-amount">{food.amount}</span>
                </span>
                <span className="bk-note-calories">{num(food.calories)}</span>
              </button>
            </li>
          ))}
          {foods.length === 0 && <li className="bk-soft">Nothing logged yet</li>}
        </ul>
      </div>
      <div className="bk-food-total">
        <span>Calories</span>
        <span>{num(total(foods, 'calories'))}</span>
      </div>
      {action}
    </div>
  );
}
