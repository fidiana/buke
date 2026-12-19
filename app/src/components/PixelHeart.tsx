import { heartHeight } from '../scores.ts'

// "k" is the outline, "f" the inside.
const art = [
  '..kkk...kkk..',
  '.kfffk.kfffk.',
  'kfffffkfffffk',
  'kfffffffffffk',
  'kfffffffffffk',
  '.kfffffffffk.',
  '..kfffffffk..',
  '...kfffffk...',
  '....kfffk....',
  '.....kfk.....',
  '......k......',
]

/** The zigzag break, as [column, row]. */
const crack = new Set(['6,3', '5,4', '5,5', '6,6', '7,7', '6,8', '6,9'])

type Props = { rows: number; broken?: boolean; faded?: boolean; size?: number }

/** A heart that fills from the bottom, and breaks when the day went over the goal. */
export function PixelHeart({ rows, broken, faded, size = 40 }: Props) {
  // The lowest inside row is the one just above the tip.
  const top = heartHeight + 1 - rows
  const color = (c: string, x: number, y: number) => {
    if (broken && crack.has(`${x},${y}`)) return '#fffaf4'
    if (c === 'k') return '#4e2434'
    if (y < top) return '#fffaf4'
    // A small shine in the upper left of the filled part.
    if (!broken && (y === 2 || y === 3) && x === 2) return '#fffaf4'
    return broken ? '#a3123f' : '#f27ba0'
  }
  return (
    <svg width={size} height={(size * art.length) / art[0].length} viewBox={`0 0 ${art[0].length} ${art.length}`}
      shapeRendering="crispEdges" aria-hidden="true" className={`max-w-full ${faded ? 'opacity-25' : ''}`}>
      {art.flatMap((row, y) =>
        [...row].map((c, x) => (c === '.' ? null : <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={color(c, x, y)} />)),
      )}
    </svg>
  )
}
