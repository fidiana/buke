import type { ReactElement } from 'react'

const ink = '#4e2434'
const light = '#ffe3ea'
const pink = '#fdb2c6'
const deep = '#f27ba0'
const lilac = '#b58cf0'

// Drawn on a 64 x 40 grid, mirrored around x = 32.
const rects: ReactElement[] = []
const px = (x: number, y: number, w: number, h: number, fill: string, className?: string) =>
  rects.push(<rect key={rects.length} x={x} y={y} width={w} height={h} fill={fill} className={className} />)
const mirrored = (x: number, y: number, w: number, h: number, fill: string, className?: string) => {
  px(x, y, w, h, fill, className)
  px(64 - x - w, y, w, h, fill, className)
}

// Holder: two arms that step inward to a crossbar
mirrored(18, 13, 4, 11, ink)
mirrored(19, 14, 2, 10, pink)
mirrored(19, 23, 5, 4, ink)
mirrored(20, 23, 2, 3, pink)
mirrored(21, 25, 5, 4, ink)
mirrored(22, 25, 3, 3, pink)
px(24, 26, 16, 4, ink)
px(24, 27, 16, 2, deep)

// Stem and base
px(28, 29, 8, 6, ink)
px(29, 30, 6, 4, pink)
px(33, 30, 2, 4, deep)
px(22, 33, 20, 3, ink)
px(20, 35, 24, 5, ink)
px(23, 34, 18, 2, pink)
px(21, 36, 22, 3, deep)
px(23, 36, 8, 1, light)

// Capsule: half-width of each row gives the stepped round shape
const half = [5, 7, 8, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 8, 7, 5]
half.forEach((w, y) => px(32 - w, y, w * 2, 1, ink))
half.forEach((w, y) => {
  if (y === 0 || y === half.length - 1) return
  const inner = Math.min(w, half[y - 1], half[y + 1]) - 1
  px(32 - inner, y, inner * 2, 1, pink)
  px(32 - inner, y, 2, 1, light)
  px(32 + inner - 2, y, 2, 1, deep)
})
px(28, 2, 4, 1, light)

// Grille slots and lower band
for (const y of [4, 7, 10, 13]) mirrored(24, y, 6, 2, ink)
px(23, 17, 18, 1, ink)
px(24, 18, 16, 2, deep)
px(31, 18, 2, 2, '#fbd25a')

// Sound arcs, lighting up from the inside out
for (const [i, x] of [12, 7, 2].entries()) {
  const reach = i * 2
  const arc = `arc arc-${i}`
  mirrored(x + 2, 6 - reach, 2, 2, lilac, arc)
  mirrored(x, 8 - reach, 2, 9 + reach * 2, lilac, arc)
  mirrored(x + 2, 17 + reach, 2, 2, lilac, arc)
}

export function PixelMic({ width = 256 }: { width?: number }) {
  return (
    <svg width={width} height={(width * 40) / 64} viewBox="0 0 64 40" shapeRendering="crispEdges" aria-hidden="true" className="max-w-full">
      {rects}
    </svg>
  )
}
