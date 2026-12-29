import { useState } from 'react';
import { num } from './format';
import { searchIcon } from './icons';
import { Loader } from './Loader';
import type { FoodEntry } from './types';

const PLUS = 'M6 1h2v5h5v2H8v5H6V8H1V6h5z';
const CHECK = 'M1 7h2v2h2v2h2V9h2V7h2V5h2V3h1v3h-2v2h-2v2H9v2H7v1H5v-2H3V9H1z';

interface Props {
  /** Foods to list: matches for the search, or recent foods while the box is empty. */
  foods: FoodEntry[];
  /** Ids of the foods added since the pop-up opened. */
  addedIds: string[];
  caloriesLeft: number;
  loading?: boolean;
  initialQuery?: string;
  onSearch: (query: string) => void;
  /** Called when a food's row is tapped, to look at it first. */
  onOpen: (food: FoodEntry) => void;
  /** Called when the mark at the end of the row is tapped: add the food, or take it out again if it was just added. */
  onToggle: (food: FoodEntry) => void;
  onDone: () => void;
}

export function FoodSearch({ foods, addedIds, caloriesLeft, loading = false, initialQuery = '', onSearch, onOpen, onToggle, onDone }: Props) {
  const [query, setQuery] = useState(initialQuery);
  const searching = query.trim() !== '';

  return (
    <div className="bk-search">
      <div className="bk-search-title">Add food</div>
      <div className="bk-search-left">{num(caloriesLeft)} calories left</div>

      <div className="bk-search-box">
        <img src={searchIcon} alt="" />
        <input
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoFocus
          aria-label="Search for a food"
          placeholder="Search for a food"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            onSearch(event.target.value.trim());
          }}
        />
      </div>

      {!loading && (
        <div className="bk-search-heading" role="status">
          {searching ? 'Results' : 'Eaten lately'}
        </div>
      )}
      <div className="bk-search-list">
        {loading && <Loader message="Searching…" />}
        {!loading && foods.map((food) => {
          const added = addedIds.includes(food.id);
          return (
            <div key={food.id} className="bk-result" data-added={added || undefined}>
              <button type="button" className="bk-result-open" onClick={() => onOpen(food)}>
                <span className="bk-result-text">
                  <span className="bk-result-name">{food.name}</span>
                  <span className="bk-result-amount">{food.amount}</span>
                </span>
                <span className="bk-result-calories">{num(food.calories)}</span>
              </button>
              <button type="button" className="bk-result-add" aria-label={`Add ${food.name}`} aria-pressed={added} onClick={() => onToggle(food)}>
                <span className="bk-result-mark">
                  <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true" shapeRendering="crispEdges">
                    <path d={added ? CHECK : PLUS} />
                  </svg>
                </span>
              </button>
            </div>
          );
        })}
        {searching && !loading && foods.length === 0 && (
          <p className="bk-search-none">No food matches “{query}”. Try a shorter word.</p>
        )}
      </div>

      <button type="button" className="bk-button bk-button-lilac" onClick={onDone}>
        {addedIds.length ? `Done, ${addedIds.length} added` : 'Done'}
      </button>
    </div>
  );
}
