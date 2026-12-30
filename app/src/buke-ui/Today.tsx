import type { ReactNode } from 'react';
import { MACROS, camera, keyboard, mic, sparkLilac, sparkMint, sparkPeach, sparkWhite } from './icons';
import { num, total } from './format';
import type { FoodEntry, Goals } from './types';

interface Props {
  foods: FoodEntry[];
  goals: Goals;
  onSay: () => void;
  onType: () => void;
  onSnap: () => void;
  onOpenFood?: () => void;
  /** The LogCard, when one is open. */
  card?: ReactNode;
}

export function Today({ foods, goals, onSay, onType, onSnap, onOpenFood, card }: Props) {
  const left = Math.max(0, goals.calories - total(foods, 'calories'));
  const log = [
    { name: 'Say', label: 'Say what you ate', icon: mic, onClick: onSay },
    { name: 'Type', label: 'Search for a food', icon: keyboard, onClick: onType },
    { name: 'Snap', label: 'Take a photo of your food', icon: camera, onClick: onSnap },
  ];

  return (
    <>
      <div className="bk-today">
        <div className="bk-sky" />
        <div className="bk-scene-scroll">
          <div className="bk-scene">
            <img className="bk-spark" src={sparkWhite} alt="" style={{ left: 292, top: 26, width: 22 }} />
            <img className="bk-spark" src={sparkWhite} alt="" style={{ left: 246, top: 84, width: 11 }} />
            <img className="bk-spark" src={sparkPeach} alt="" style={{ left: 168, top: 182, width: 22 }} />
            <img className="bk-spark" src={sparkLilac} alt="" style={{ left: 36, top: 328, width: 11 }} />
            <img className="bk-spark" src={sparkMint} alt="" style={{ left: 246, top: 416, width: 22 }} />

            <div className="bk-left">
              <div className="bk-left-label">Calories left</div>
              <div className="bk-left-number">{num(left)}</div>
            </div>

            {/* Stretched to the height of the scene, so the dots stay between the icons. */}
            <svg className="bk-route" viewBox="0 0 344 500" preserveAspectRatio="none" aria-hidden="true">
              <path className="bk-route-zigzag" d="M142 218L220 256M222 312L146 366" />
              <path className="bk-route-row" d="M106 310L128 335M216 335L238 310" />
            </svg>

            {MACROS.map((macro) => {
              const eaten = total(foods, macro.key);
              const goal = goals[macro.key];
              const share = goal > 0 ? Math.min(1, eaten / goal) : 0;
              const height = Math.round(macro.low + share * (macro.high - macro.low));
              return (
                <button
                  key={macro.key}
                  type="button"
                  className={`bk-macro bk-macro-${macro.key}`}
                  aria-label={`${macro.label}, ${num(eaten)} of ${num(goal)} grams`}
                  onClick={onOpenFood}
                >
                  <span className="bk-fill">
                    <img src={macro.empty} alt="" draggable={false} />
                    <span className="bk-fill-level" style={{ height }}>
                      <img src={macro.full} alt="" draggable={false} />
                    </span>
                  </span>
                  <span className="bk-macro-name">{macro.label}</span>
                  <span className="bk-macro-amount">
                    {num(eaten)} of {num(goal)} g
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="bk-log">
          {log.map((item) => (
            <div key={item.name}>
              <button type="button" className="bk-log-button" aria-label={item.label} onClick={item.onClick}>
                <img src={item.icon} alt="" />
              </button>
              <div className="bk-log-name">{item.name}</div>
            </div>
          ))}
        </div>
      </div>
      {card}
    </>
  );
}
