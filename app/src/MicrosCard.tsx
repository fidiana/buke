import { useEffect, useState } from 'react'
import { microKeys, microTotal, nutrientInfo, type Info } from '../shared/nutrients.ts'
import { lookupMicros } from './api.ts'
import { setMicros, type Entry } from './db.ts'

/** Small amounts keep their decimals, so that 0.4 mg does not read as 0. */
const amountText = (n: number) => (n === 0 ? '0' : n < 1 ? n.toFixed(2) : n < 10 ? n.toFixed(1) : Math.round(n).toLocaleString('en-US'))

const GROUPS: { group: Info['group']; title: string }[] = [
  { group: 'vitamin', title: 'Vitamins' },
  { group: 'mineral', title: 'Minerals' },
]

/** Looks up vitamins and minerals for foods saved without them. */
function useBackfill(entries: Entry[]) {
  const wanted = [...new Set(entries.filter((e) => !e.micros).map((e) => e.foodId))].sort().join(',')
  const [failed, setFailed] = useState('')

  useEffect(() => {
    if (!wanted) return
    let current = true
    const ids = wanted.split(',').slice(0, 50)
    lookupMicros(ids)
      .then(async ({ micros }) => {
        await setMicros(micros)
        if (current && ids.some((id) => !micros[id])) setFailed(wanted)
      })
      .catch(() => {
        if (current) setFailed(wanted)
      })
    return () => {
      current = false
    }
  }, [wanted])

  return { loading: !!wanted && failed !== wanted, failed: !!wanted && failed === wanted }
}

/** The pop-up behind "See micronutrients": the day's vitamins and minerals, with the FDA daily value for adults. */
export function MicrosCard({ entries, onClose }: { entries: Entry[]; onClose: () => void }) {
  const backfill = useBackfill(entries)

  return (
    <div className="bk-card bk-micros" role="dialog" aria-label="Micronutrients">
      <button type="button" className="bk-close" aria-label="Close" onClick={onClose}>
        <svg viewBox="0 0 9 9" width="18" height="18" aria-hidden="true" shapeRendering="crispEdges">
          <path d="M1 1h2v1h1v1h1V2h1V1h2v2H7v1H6v1h1v1h1v2H6V7H5V6H4v1H3v1H1V6h1V5h1V4H2V3H1z" />
        </svg>
      </button>
      <p className="bk-card-title">Micronutrients</p>
      <p className="bk-heard" role="status">
        {entries.length === 0
          ? 'Nothing logged on this day yet.'
          : backfill.loading
            ? 'Looking up nutrients…'
            : backfill.failed
              ? 'Some foods could not be looked up, so these may be low.'
              : 'Percent of the daily value for adults.'}
      </p>
      <div className="bk-micros-list">
        {GROUPS.map(({ group, title }) => (
          <div key={group}>
            <div className="bk-group-head">
              <span>{title}</span>
            </div>
            {microKeys
              .filter((key) => nutrientInfo[key].group === group)
              .map((key) => {
                const info = nutrientInfo[key]
                const { amount, known } = microTotal(entries, key)
                const percent = known && info.daily ? `${Math.round((amount / info.daily) * 100)}%` : ''
                return (
                  <div key={key} className="bk-food-row">
                    <span>
                      {info.name} <span className="bk-food-amount">{known ? `${amountText(amount)} ${info.unit}` : 'no data'}</span>
                    </span>
                    <span className="bk-nowrap">{percent}</span>
                  </div>
                )
              })}
          </div>
        ))}
      </div>
    </div>
  )
}
