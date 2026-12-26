import type { ReactNode } from 'react';
import { MACROS } from './icons';
import { num, total } from './format';
import type { FoodEntry } from './types';

/** action is shown under the total, for example a button that opens more detail. */
export function Food({ foods, action }: { foods: FoodEntry[]; action?: ReactNode }) {
  return (
    <div className="bk-food">
      <div className="bk-food-list">
        {MACROS.map((macro) => (
          <div key={macro.key} className="bk-group">
            <div className="bk-group-rail">
              <img src={macro.full} alt="" draggable={false} />
              <span />
            </div>
            <div className="bk-group-body">
              <div className="bk-group-head">
                <span>{macro.label}</span>
                <span>{num(total(foods, macro.key))} g</span>
              </div>
              {foods
                .filter((food) => food[macro.key] > 0)
                .sort((a, b) => b[macro.key] - a[macro.key])
                .map((food) => (
                  <div key={food.id} className="bk-food-row">
                    <span>
                      {food.name} <span className="bk-food-amount">{food.amount}</span>
                    </span>
                    <span className="bk-nowrap">{num(food[macro.key])} g</span>
                  </div>
                ))}
            </div>
          </div>
        ))}
      </div>
      <div className="bk-food-total">
        <span>Calories</span>
        <span>{num(total(foods, 'calories'))}</span>
      </div>
      {action}
    </div>
  );
}
