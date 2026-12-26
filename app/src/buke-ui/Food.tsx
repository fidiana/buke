import type { ReactNode } from 'react';
import { num, total } from './format';
import type { FoodEntry } from './types';

/** The day's foods on a ruled notebook page, in the order they were logged. action is shown under the total. */
export function Food({ foods, action }: { foods: FoodEntry[]; action?: ReactNode }) {
  return (
    <div className="bk-food">
      <div className="bk-food-list">
        <ul className="bk-notebook">
          {foods.map((food) => (
            <li key={food.id}>
              <span>
                {food.name} <span className="bk-food-amount">{food.amount}</span>
              </span>
              <span className="bk-note-calories">{num(food.calories)}</span>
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
