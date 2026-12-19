import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type ReactNode } from 'react'
import { PixelHeart } from '../components/PixelHeart.tsx'
import { PixelPanel } from '../components/PixelPanel.tsx'
import { Shell, type Tab } from '../components/Shell.tsx'
import { WeightQuest } from '../components/WeightQuest.tsx'
import { db, shiftDay } from '../db.ts'
import { goals, number } from '../goals.ts'
import { dailyCalories, heartHeight, heartRows, weekDays } from '../scores.ts'

const weekdays = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']

function format(date: string, options: Intl.DateTimeFormatOptions) {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', options).toUpperCase()
}

type Props = { today: string; onOpenDay: (date: string) => void; onTab: (tab: Tab) => void; action: ReactNode }

/** A week of hearts, one per day, with the weight goal's world map underneath. */
export function Progress({ today, onOpenDay, onTab, action }: Props) {
  /** Weeks back from this one. */
  const [back, setBack] = useState(0)
  const entries = useLiveQuery(() => db.entries.toArray(), [])
  const days = dailyCalories(entries ?? [])
  const week = weekDays(shiftDay(today, -7 * back))
  const short = (date: string) => format(date, { month: 'short', day: 'numeric' })
  const title = back === 0 ? 'THIS WEEK' : `${short(week[0])} - ${short(week[6])}`

  return (
    <Shell tab="progress" onTab={onTab} action={action}>
      <PixelPanel className="flex flex-col gap-1 bg-pink-100 p-1.5">
        <div className="flex items-center justify-between leading-none">
          <button type="button" aria-label="Previous week" onClick={() => setBack(back + 1)} className="size-8 cursor-pointer text-3xl">&lt;</button>
          <h2 className="m-0 text-2xl font-normal">{title}</h2>
          <button type="button" aria-label="Next week" disabled={back === 0} onClick={() => setBack(back - 1)} className="size-8 cursor-pointer text-3xl disabled:opacity-30">&gt;</button>
        </div>
        <div className="grid grid-cols-7 rounded-md bg-cream p-0.5 text-center leading-none">
          {week.map((date, i) => {
            const kcal = days.get(date)
            const future = date > today
            const spoken = `${format(date, { weekday: 'long', month: 'long', day: 'numeric' })}: ${kcal === undefined ? 'nothing logged' : `${number(kcal)} calories${kcal > goals.kcal ? ', over goal' : ''}`}`
            return (
              <button key={date} type="button" disabled={future} aria-label={spoken} onClick={() => onOpenDay(date)}
                className={`flex min-w-0 cursor-pointer flex-col items-center gap-0.5 rounded-md border-2 py-0.5 disabled:cursor-default ${date === today ? 'border-ink bg-butter-100' : 'border-transparent'}`}>
                <span className={`text-lg leading-none ${future ? 'opacity-40' : 'opacity-70'}`}>{weekdays[i]} {Number(date.slice(8))}</span>
                <PixelHeart size={34} rows={heartRows(kcal ?? 0, goals.kcal)} broken={(kcal ?? 0) > goals.kcal} faded={kcal === undefined} />
                {/* A dash keeps the days level when nothing was logged. */}
                <span className={`text-xl leading-none ${kcal === undefined ? 'opacity-40' : ''}`}>{kcal ?? '-'}</span>
              </button>
            )
          })}
        </div>
        <div className="flex justify-center gap-4 text-lg leading-none">
          <span className="flex items-center gap-1"><PixelHeart size={20} rows={4} /> filling</span>
          <span className="flex items-center gap-1"><PixelHeart size={20} rows={heartHeight} /> goal {number(goals.kcal)}</span>
          <span className="flex items-center gap-1"><PixelHeart size={20} rows={heartHeight} broken /> over</span>
        </div>
      </PixelPanel>

      <WeightQuest today={today} />
    </Shell>
  )
}
