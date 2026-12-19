import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { microKeys, microTotal, nutrientInfo, type Info } from '../../shared/nutrients.ts'
import { total } from '../../shared/nutrition.ts'
import { lookupMicros } from '../api.ts'
import { DayBar } from '../components/DayBar.tsx'
import { PixelPanel } from '../components/PixelPanel.tsx'
import { SegmentBar } from '../components/SegmentBar.tsx'
import { Shell, type Tab } from '../components/Shell.tsx'
import { setMicros, type Entry } from '../db.ts'
import { goals, number } from '../goals.ts'

/** Small amounts keep their decimals, so that 0.4 mg does not read as 0. */
const amountText = (n: number) => (n === 0 ? '0' : n < 1 ? n.toFixed(2) : n < 10 ? n.toFixed(1) : number(n))

type RowProps = {
  name: string
  unit: string
  /** Null when no logged food lists this nutrient. */
  amount: number | null
  target?: number
  limit?: boolean
  /** Some foods do not list it. */
  partial?: boolean
  fill?: string
  strong?: boolean
}

function Row({ name, unit, amount, target, limit, partial, fill = 'bg-mint-500', strong }: RowProps) {
  const percent = target && amount !== null ? Math.round((amount / target) * 100) : null
  const over = limit && percent !== null && percent > 100
  return (
    <li className={`flex flex-col gap-0.5 ${strong ? '' : 'pl-3'}`}>
      <div className={`flex items-baseline gap-2 leading-none ${strong ? 'text-3xl' : 'text-xl'}`}>
        <span className="min-w-0 flex-1">{name}</span>
        <span className="shrink-0">
          {amount === null ? <span className="opacity-60">no data</span> : <>{amountText(amount)} {unit}{partial && '*'}</>}
        </span>
        <span className={`w-14 shrink-0 text-right ${over ? 'text-[#a3123f]' : 'opacity-70'}`}>{percent === null ? '' : `${percent}%`}</span>
      </div>
      {target !== undefined && amount !== null && (
        <SegmentBar value={amount} max={target} segments={16} label={name} height="h-2" fill={over ? 'bg-[#a3123f]' : limit ? 'bg-butter-500' : fill} />
      )}
    </li>
  )
}

function Section({ title, tone, children }: { title: string; tone: string; children: ReactNode }) {
  return (
    <PixelPanel className={`flex flex-col gap-1.5 p-2 ${tone}`}>
      <h2 className="m-0 px-1 text-2xl font-normal leading-none">{title}</h2>
      <ul className="m-0 flex list-none flex-col gap-2 rounded-md bg-cream p-2">{children}</ul>
    </PixelPanel>
  )
}

/** Looks up micronutrients for foods that were logged without them. */
function useBackfill(entries: Entry[] | undefined) {
  const wanted = [...new Set((entries ?? []).filter((e) => !e.micros).map((e) => e.foodId))].sort().join(',')
  const [failed, setFailed] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!wanted) return
    let current = true
    const ids = wanted.split(',').slice(0, 50)
    setFailed('')
    lookupMicros(ids)
      .then(async ({ micros }) => {
        await setMicros(micros)
        if (current && ids.some((id) => !micros[id])) setFailed(wanted)
      })
      .catch(() => { if (current) setFailed(wanted) })
    return () => { current = false }
  }, [wanted, attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  return { loading: !!wanted && failed !== wanted, failed: !!wanted && failed === wanted, retry }
}

type Props = { date: string; today: string; entries: Entry[] | undefined; onDate: (date: string) => void; onTab: (tab: Tab) => void; action: ReactNode }

export function Nutrition({ date, today, entries, onDate, onTab, action }: Props) {
  const list = entries ?? []
  const eaten = total(list)
  const backfill = useBackfill(entries)
  let anyPartial = false

  const rows = (group: Info['group']) =>
    microKeys.filter((key) => nutrientInfo[key].group === group).map((key) => {
      const info = nutrientInfo[key]
      const { amount, known } = microTotal(list, key)
      const partial = known > 0 && known < list.length
      anyPartial ||= partial
      return <Row key={key} name={info.name} unit={info.unit} amount={known ? amount : null} target={info.daily} limit={info.limit} partial={partial} />
    })

  const sections = list.length > 0 && (
    <>
      <Section title="MACROS" tone="bg-pink-100">
        <Row strong name="Calories" unit="kcal" amount={eaten.kcal} target={goals.kcal} fill="bg-pink-500" />
        <Row strong name="Protein" unit="g" amount={eaten.protein} target={goals.protein} />
        <Row strong name="Carbs" unit="g" amount={eaten.carbs} target={goals.carbs} fill="bg-butter-500" />
        {rows('carbs')}
        <Row strong name="Fat" unit="g" amount={eaten.fat} target={goals.fat} fill="bg-lilac-500" />
        {rows('fat')}
      </Section>
      <Section title="VITAMINS" tone="bg-butter-100">{rows('vitamin')}</Section>
      <Section title="MINERALS" tone="bg-mint-100">{rows('mineral')}</Section>
      <Section title="OTHER" tone="bg-lilac-100">{rows('other')}</Section>
    </>
  )

  return (
    <Shell tab="nutrition" onTab={onTab} action={action}>
      <PixelPanel className="bg-pink-100 px-3 py-1">
        <DayBar date={date} today={today} onDate={onDate} />
      </PixelPanel>
      {backfill.loading && <div role="status" className="text-center">Looking up nutrients...</div>}
      {backfill.failed && (
        <div role="alert" className="rounded-md border-2 border-ink bg-butter-100 p-2 text-center">
          Some nutrients could not be looked up. <button type="button" className="cursor-pointer underline" onClick={backfill.retry}>Try again</button>
        </div>
      )}
      {entries?.length === 0 && <p className="m-auto text-center opacity-70">Nothing logged on this day.<br />Tap Log food and say what you ate.</p>}
      {sections}
      {list.length > 0 && (
        <p className="m-0 px-1 text-center text-lg leading-tight opacity-70">
          {anyPartial && <>* Not every food lists this, so you may have had more.<br /></>}
          Calories, protein, carbs and fat compare to your goals. The rest use FDA daily values for adults. Yellow and red bars are amounts to stay under.
        </p>
      )}
    </Shell>
  )
}
