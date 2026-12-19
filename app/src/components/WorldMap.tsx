import { alongPath, fromKg, questProgress, type Goal } from '../quest.ts'
import { Icon } from './Icon.tsx'

/** Start first, goal last. The path between them runs in straight lines. */
const stops: [number, number][] = [[12, 54], [38, 54], [38, 36], [66, 36], [66, 18], [86, 18]]

const trees: [number, number][] = [[6, 14], [16, 26], [52, 52], [84, 40], [74, 52], [50, 8], [6, 34]]

export function WorldMap({ goal, nowKg }: { goal: Goal; nowKg: number }) {
  const progress = questProgress(goal.startKg, goal.goalKg, nowKg)
  const [x, y] = alongPath(stops, progress)
  const last = stops.length - 1
  const path = stops.map(([px, py]) => `${px},${py}`).join(' ')
  const weightAt = (i: number) => fromKg(goal.startKg + ((goal.goalKg - goal.startKg) * i) / last, goal.unit)

  return (
    <svg viewBox="0 0 96 66" shapeRendering="crispEdges" className="w-full rounded-md border-2 border-ink" role="img"
      aria-label={`World map: ${Math.round(progress * 100)}% of the way to ${fromKg(goal.goalKg, goal.unit)} ${goal.unit}`}>
      <rect width="96" height="66" fill="#cdf0dc" />
      {/* A pond and some trees. */}
      <path d="M16 4h18v3h4v8h-6v3H20v-4h-4z" fill="#bcd7fa" />
      <path d="M20 8h6v1h-6zM28 13h5v1h-5z" fill="#fffaf4" />
      {trees.map(([tx, ty]) => (
        <g key={`${tx},${ty}`} transform={`translate(${tx} ${ty})`}>
          <path d="M2 0h2v1h1v1h1v3H0V2h1V1h1z" fill="#4f8a4a" />
          <path d="M2 5h2v2H2z" fill="#a8693a" />
        </g>
      ))}
      <polyline points={path} fill="none" stroke="#4e2434" strokeWidth="6" strokeLinejoin="miter" />
      <polyline points={path} fill="none" stroke="#fde7b4" strokeWidth="4" strokeLinejoin="miter" />
      {stops.map(([px, py], i) => {
        // A small allowance, so that a stop counts when the shown weight reaches it.
        const cleared = progress * last >= i - 0.001
        return (
          <g key={i}>
            <path d={`M${px - 3} ${py - 4}h6v1h1v6h-1v1h-6v-1h-1v-6h1z`} fill="#4e2434" />
            <rect x={px - 3} y={py - 3} width="6" height="6" fill={cleared ? '#5cdfa8' : '#f27ba0'} />
            <rect x={px - 2} y={py - 2} width="2" height="1" fill="#fffaf4" />
            {/* Where the path comes up from below, the number goes above the stop instead. */}
            <text x={px} y={stops[i - 1]?.[1] > py ? py - 6 : py + 10} textAnchor="middle" fontSize="6" fill="#4e2434">{weightAt(i)}</text>
          </g>
        )
      })}
      {/* The goal flag. */}
      <g transform={`translate(${stops[last][0]} ${stops[last][1] - 18})`}>
        <rect width="1" height="15" fill="#4e2434" />
        <path d="M1 0h8v2H7v2h2v2H1z" fill="#e0566f" />
      </g>
      {/* You. */}
      <g transform={`translate(${x - 7} ${y - 13})`}>
        <g className="reader-bob">
          <Icon name="bread" size={14} />
        </g>
      </g>
    </svg>
  )
}
