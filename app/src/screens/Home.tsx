import { useState } from 'react'
import { total } from '../../shared/nutrition.ts'
import { Icon, type IconName } from '../components/Icon.tsx'
import { DayBar } from '../components/DayBar.tsx'
import { PixelButton } from '../components/PixelButton.tsx'
import { PixelPanel } from '../components/PixelPanel.tsx'
import { SegmentBar } from '../components/SegmentBar.tsx'
import { Shell, type Tab } from '../components/Shell.tsx'
import { db, setGrams, type Entry } from '../db.ts'
import { foodIcon } from '../foodIcon.ts'
import { goals, number } from '../goals.ts'

const macros: [string, IconName, 'protein' | 'carbs' | 'fat', string, string, string][] = [
  ['PROTEIN', 'meat', 'protein', 'bg-mint-100', 'bg-mint-500', 'bg-[#3f6b55]'],
  ['CARBS', 'rice', 'carbs', 'bg-butter-100', 'bg-butter-500', 'bg-[#96601f]'],
  ['FAT', 'avocado', 'fat', 'bg-lilac-100', 'bg-lilac-500', 'bg-[#5b3d8c]'],
]

function FoodRow({ entry, open, onToggle }: { entry: Entry; open: boolean; onToggle: () => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const grams = Number((draft ?? '').replace(',', '.'))
  return (
    <li className="shrink-0 rounded-md border-2 border-ink bg-cream">
      <button type="button" aria-expanded={open} onClick={() => { setDraft(null); onToggle() }} className="flex min-h-12 w-full cursor-pointer items-center gap-3 px-3 py-1 text-left">
        <Icon name={foodIcon(entry.name)} size={32} />
        <span className="min-w-0 flex-1 leading-none">
          <span className="block truncate text-2xl leading-none">{entry.name}</span>
          <span className="text-lg leading-none opacity-70">{entry.grams} g</span>
        </span>
        <span className="shrink-0"><span className="text-3xl">{number(entry.kcal)}</span> kcal</span>
      </button>
      {open && draft === null && (
        <div className="grid grid-cols-2 gap-2 px-2 pb-2">
          <button type="button" onClick={() => setDraft(String(entry.grams))} className="min-h-11 cursor-pointer rounded-md border-2 border-ink bg-pink-100">Edit</button>
          <button type="button" onClick={() => void db.entries.delete(entry.id)} className="min-h-11 cursor-pointer rounded-md border-2 border-ink bg-pink-100">Delete</button>
        </div>
      )}
      {open && draft !== null && (
        <form className="flex items-center gap-2 px-2 pb-2" onSubmit={(e) => {
          e.preventDefault()
          if (grams > 0 && grams <= 5000) void setGrams(entry, grams).then(() => setDraft(null))
        }}>
          <label className="flex flex-1 items-center gap-2">
            <input autoFocus inputMode="decimal" value={draft} onChange={(e) => setDraft(e.target.value)} className="min-h-11 w-full min-w-0 rounded-md border-2 border-ink bg-white/60 px-2 text-2xl" />
            grams
          </label>
          <button type="submit" disabled={!(grams > 0 && grams <= 5000)} className="min-h-11 cursor-pointer rounded-md border-2 border-ink bg-mint-100 px-4 disabled:opacity-40">Save</button>
        </form>
      )}
    </li>
  )
}

type Props = { date: string; today: string; entries: Entry[] | undefined; onDate: (date: string) => void; onLog: () => void; onTab: (tab: Tab) => void }

export function Home({ date, today, entries, onDate, onLog, onTab }: Props) {
  const [open, setOpen] = useState<string | null>(null)
  const eaten = total(entries ?? [])
  const left = goals.kcal - eaten.kcal

  return (
    <Shell tab="home" onTab={onTab} action={<PixelButton className="mx-4" onClick={onLog}>+ LOG FOOD</PixelButton>}>
      <PixelPanel className="flex flex-col gap-2 bg-pink-100 p-3">
        <DayBar date={date} today={today} onDate={onDate} />
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span data-testid="eaten" className="text-7xl leading-none">{number(eaten.kcal)}</span>
            <span>/ {number(goals.kcal)} kcal</span>
          </div>
          <PixelPanel className="bg-mint-100 px-3 py-1 text-center leading-none">
            <div className="text-4xl">{number(Math.abs(left))}</div>
            <div className="text-lg">{left >= 0 ? 'REMAINING' : 'OVER'}</div>
          </PixelPanel>
        </div>
        <SegmentBar value={eaten.kcal} max={goals.kcal} segments={18} label="Calories" />
      </PixelPanel>

      <div className="grid grid-cols-3 gap-2">
        {macros.map(([name, icon, key, bg, fill, edge]) => (
          <PixelPanel key={name} edge={edge} className={`flex flex-col gap-1 p-2 ${bg}`}>
            <div className="flex items-center gap-1">
              <Icon name={icon} size={30} />
              <div className="leading-none">
                <div className="text-lg">{name}</div>
                <div className="text-3xl">{number(eaten[key])} g</div>
              </div>
            </div>
            <div className="text-center text-lg leading-none">/ {goals[key]} g</div>
            <SegmentBar value={eaten[key]} max={goals[key]} segments={8} label={name} fill={fill} height="h-3" />
          </PixelPanel>
        ))}
      </div>

      <PixelPanel wrap="flex min-h-40 flex-1 shrink! flex-col" className="flex min-h-0 flex-col gap-1.5 bg-pink-100 p-2">
        <div className="flex items-baseline justify-between px-1 leading-none">
          <h2 className="m-0 text-2xl font-normal">FOOD LOG</h2>
          {!!entries?.length && <span>{entries.length} {entries.length === 1 ? 'item' : 'items'}</span>}
        </div>
        {entries?.length === 0 && <p className="m-auto text-center opacity-70">Nothing logged yet.<br />Tap Log food and say what you ate.</p>}
        <ul className="m-0 flex min-h-0 flex-1 list-none flex-col gap-1.5 overflow-y-auto p-0 [scrollbar-width:none]">
          {[...(entries ?? [])].reverse().map((entry) => (
            <FoodRow key={entry.id} entry={entry} open={open === entry.id} onToggle={() => setOpen(open === entry.id ? null : entry.id)} />
          ))}
        </ul>
      </PixelPanel>
    </Shell>
  )
}
