import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { FoodSearch } from './FoodSearch';
import { listeningMic } from './icons';
import { Loader } from './Loader';
import type { FoodEntry, LogStep } from './types';

// The mic picture holds four frames side by side: quiet, loud, medium, loudest.
const frameFor = (level: number) => (level < 0.25 ? 0 : level < 0.5 ? 2 : level < 0.8 ? 1 : 3);

interface Props {
  step: LogStep;
  onCancel: () => void;
  onDoneTalking: () => void;
  onSearch: (query: string) => void;
  onOpenFood: (food: FoodEntry) => void;
  onToggleFood: (food: FoodEntry) => void;
  onTakePhoto: () => void;
  onAnswer: (optionId: string) => void;
  /** Put your live camera here, for example a <video>. */
  viewfinder?: ReactNode;
  /** Shown at the top of the search pop-up. */
  caloriesLeft: number;
}

/** The card for saying, searching or photographing food, and for the question afterwards. */
export function LogCard({
  step,
  onCancel,
  onDoneTalking,
  onSearch,
  onOpenFood,
  onToggleFood,
  onTakePhoto,
  onAnswer,
  viewfinder,
  caloriesLeft,
}: Props) {
  const transcriptRef = useRef<HTMLDivElement>(null);
  const transcript = step.kind === 'listening' ? step.transcript : '';

  // Once the text is taller than the card, keep the newest words in view.
  useLayoutEffect(() => {
    const box = transcriptRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [transcript]);

  if (step.kind === 'closed') return null;

  return (
    <div className={`bk-card bk-card-${step.kind}`}>
      <button type="button" className="bk-close" aria-label={step.kind === 'search' ? 'Close' : 'Cancel'} onClick={onCancel}>
        <svg viewBox="0 0 9 9" width="18" height="18" aria-hidden="true" shapeRendering="crispEdges">
          <path d="M1 1h2v1h1v1h1V2h1V1h2v2H7v1H6v1h1v1h1v2H6V7H5V6H4v1H3v1H1V6h1V5h1V4H2V3H1z" />
        </svg>
      </button>

      {step.kind === 'listening' && (
        <div>
          <div className="bk-mic">
            <img
              src={listeningMic}
              alt=""
              style={
                step.level === undefined
                  ? undefined
                  : { animation: 'none', transform: `translateX(-${frameFor(step.level) * 25}%)` }
              }
            />
          </div>
          <div>
            <div className="bk-speech-title">Listening</div>
            <div className="bk-transcript" ref={transcriptRef} aria-live="polite">
              <p>
                {step.transcript}
                <span className="bk-caret" aria-hidden="true" />
              </p>
            </div>
          </div>
          <button type="button" className="bk-button bk-button-pink" onClick={onDoneTalking}>
            Done
          </button>
        </div>
      )}

      {step.kind === 'search' && (
        <FoodSearch
          foods={step.foods}
          addedIds={step.addedIds}
          loading={step.loading}
          caloriesLeft={caloriesLeft}
          onSearch={onSearch}
          onOpen={onOpenFood}
          onToggle={onToggleFood}
          onDone={onCancel}
        />
      )}

      {step.kind === 'photo' && (
        <div>
          <p className="bk-card-title bk-photo-title">Fit your plate in the frame</p>
          <div className="bk-viewfinder">
            {viewfinder}
            <svg viewBox="0 0 268 148" aria-hidden="true">
              <path d="M12 36V12h24M232 12h24v24M256 112v24h-24M36 136H12v-24" />
            </svg>
          </div>
          <button type="button" className="bk-button bk-button-blue" onClick={onTakePhoto}>
            Take photo
          </button>
        </div>
      )}

      {step.kind === 'loading' && (
        <div>
          <p className="bk-heard">{step.heard}</p>
          <Loader message={step.message} />
        </div>
      )}

      {step.kind === 'question' && (
        <div>
          <p className="bk-heard">{step.heard}</p>
          <p className="bk-card-title bk-question">{step.question}</p>
          <div className="bk-options">
            {step.options.map((option) => (
              <button key={option.id} type="button" className="bk-option" onClick={() => onAnswer(option.id)}>
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
