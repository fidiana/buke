import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { dayKey, db } from './db.ts'
import { PixelButton } from './components/PixelButton.tsx'
import type { Tab } from './components/Shell.tsx'
import { Home } from './screens/Home.tsx'
import { LogModal } from './screens/LogModal.tsx'
import { Nutrition } from './screens/Nutrition.tsx'
import { Progress } from './screens/Progress.tsx'

export function App() {
  const [today, setToday] = useState(dayKey)
  /** Null means "follow today". */
  const [picked, setPicked] = useState<string | null>(null)
  const [logging, setLogging] = useState(false)
  const [tab, setTab] = useState<Tab>('home')
  const date = picked ?? today
  const entries = useLiveQuery(() => db.entries.where('date').equals(date).sortBy('createdAt'), [date])

  // Move to the new day if the app is left open past midnight.
  useEffect(() => {
    const check = () => setToday(dayKey())
    const timer = setInterval(check, 60_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  useEffect(() => {
    // Ask the browser not to clear the saved food log when space runs low.
    void navigator.storage?.persist?.()
  }, [])

  const page = { date, today, entries, onTab: setTab, onDate: (next: string) => setPicked(next >= today ? null : next) }
  const log = () => {
    // Keep the same day while logging, even if midnight passes.
    setPicked(date === today ? null : date)
    setLogging(true)
  }

  return (
    <>
      {tab === 'home' && <Home {...page} onLog={log} />}
      {tab === 'nutrition' && <Nutrition {...page} action={<PixelButton className="mx-4" onClick={log}>+ LOG FOOD</PixelButton>} />}
      {tab === 'progress' && (
        <Progress
          today={today}
          onTab={setTab}
          onOpenDay={(day) => {
            page.onDate(day)
            setTab('home')
          }}
          // No day is shown as selected here, so new food goes to today.
          action={<PixelButton className="mx-4" onClick={() => { setPicked(null); setLogging(true) }}>+ LOG FOOD</PixelButton>}
        />
      )}
      {logging && <LogModal date={date} onClose={() => setLogging(false)} />}
    </>
  )
}
