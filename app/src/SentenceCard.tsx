import { useState } from 'react'

type Props = { onDone: (sentence: string) => void; onCancel: () => void }

/**
 * Typing the sentence instead of saying it, until voice is set up.
 * What is typed goes the same way as what is heard: read by Claude, then the questions one by one.
 */
export function SentenceCard({ onDone, onCancel }: Props) {
  const [text, setText] = useState('')
  const sentence = text.trim()
  const done = () => {
    if (sentence) onDone(sentence)
  }

  return (
    <div className="bk-card bk-card-sentence">
      <button type="button" className="bk-close" aria-label="Cancel" onClick={onCancel}>
        <svg viewBox="0 0 9 9" width="18" height="18" aria-hidden="true" shapeRendering="crispEdges">
          <path d="M1 1h2v1h1v1h1V2h1V1h2v2H7v1H6v1h1v1h1v2H6V7H5V6H4v1H3v1H1V6h1V5h1V4H2V3H1z" />
        </svg>
      </button>
      <p className="bk-card-title">What did you eat?</p>
      <p className="bk-heard">Voice is not set up yet, so type it the way you would say it.</p>
      <div className="bk-search-box bk-sentence-box">
        <textarea
          aria-label="What did you eat?"
          placeholder="Some olive oil and a few bananas"
          maxLength={2000}
          rows={3}
          autoFocus
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            // Enter sends, like Done; Shift+Enter starts a new line.
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault()
              done()
            }
          }}
        />
      </div>
      <button type="button" className="bk-button bk-button-pink" disabled={!sentence} onClick={done}>
        Done
      </button>
    </div>
  )
}
