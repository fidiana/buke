import { shiftDay } from '../db.ts'

function dayTitle(date: string, today: string) {
  if (date === today) return 'TODAY'
  if (date === shiftDay(today, -1)) return 'YESTERDAY'
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase()
}

export function DayBar({ date, today, onDate }: { date: string; today: string; onDate: (date: string) => void }) {
  return (
    <div className="flex items-center justify-between text-2xl leading-none">
      <button type="button" aria-label="Previous day" onClick={() => onDate(shiftDay(date, -1))} className="size-9 cursor-pointer">&lt;</button>
      {dayTitle(date, today)}
      <button type="button" aria-label="Next day" disabled={date === today} onClick={() => onDate(shiftDay(date, 1))} className="size-9 cursor-pointer disabled:opacity-30">&gt;</button>
    </div>
  )
}
