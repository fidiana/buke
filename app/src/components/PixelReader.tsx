import type { ReactElement } from 'react'

// A bread slice (bukë) leafing through a food book, drawn on a 64 x 46 grid.
const ink = '#4e2434'
const white = '#fffaf4'
const crust = '#f0a04b'
const crumb = '#fde7b4'
const pink = '#fdb2c6'
const deep = '#f27ba0'
const lilac = '#b58cf0'
const line = '#e2ccfa'

function painter() {
  const rects: ReactElement[] = []
  const px = (x: number, y: number, w: number, h: number, fill: string) =>
    rects.push(<rect key={rects.length} x={x} y={y} width={w} height={h} fill={fill} />)
  return { rects, px }
}

/** The slice: each row is [left edge, width, y, height], mirrored shape with a domed top. */
function bread() {
  const { rects, px } = painter()
  const rows = [[24, 16, 1, 2], [20, 24, 3, 2], [18, 28, 5, 6], [20, 24, 11, 20]]
  for (const [x, w, y, h] of rows) px(x - 1, y - 1, w + 2, h + 2, ink)
  for (const [x, w, y, h] of rows) px(x, y, w, h, crust)
  px(24, 4, 16, 1, crumb)
  px(21, 6, 22, 5, crumb)
  px(22, 11, 20, 19, crumb)
  // Cheeks and an open mouth
  px(23, 19, 3, 2, pink)
  px(38, 19, 3, 2, pink)
  px(30, 19, 4, 3, ink)
  px(31, 21, 2, 1, deep)
  return rects
}

function eyes(shift: number) {
  const { rects, px } = painter()
  for (const x of [25, 35]) {
    px(x + shift, 13, 4, 5, ink)
    px(x + shift + 1, 14, 1, 2, white)
  }
  return rects
}

function book() {
  const { rects, px } = painter()
  px(5, 29, 54, 16, ink)
  px(6, 30, 52, 14, lilac)
  for (const x of [8, 33]) {
    px(x - 1, 27, 25, 15, ink)
    px(x, 28, 23, 13, white)
    for (const y of [31, 34, 37]) px(x + 3, y, y === 37 ? 11 : 17, 1, line)
  }
  px(31, 27, 2, 16, ink)
  // A little food picture on the left page
  px(12, 32, 5, 4, deep)
  px(14, 31, 1, 1, ink)
  return rects
}

/** Hands holding the book, one on each side. */
function hands() {
  const { rects, px } = painter()
  for (const x of [3, 55]) {
    px(x, 33, 6, 8, ink)
    px(x + 1, 34, 4, 6, crust)
    px(x + 1, 34, 4, 2, crumb)
  }
  return rects
}

/**
 * One moment of a page turning around the spine. `reach` is how far it stretches
 * sideways, `lift` how high its free edge is, `side` 1 for right and -1 for left.
 */
function page(reach: number, lift: number, side: 1 | -1) {
  const { rects, px } = painter()
  for (let i = 0; i < reach; i++) {
    const x = side > 0 ? 32 + i : 31 - i
    // Rise in steps of two columns so the curve stays blocky.
    const rise = Math.round((lift * (Math.floor(i / 2) * 2 + 2)) / reach)
    const top = 27 - rise
    px(x, top, 1, 15, ink)
    if (i < reach - 1) {
      px(x, top + 1, 1, 13, white)
      for (const y of [4, 7, 10]) if (i > 1 && i < reach - 2) px(x, top + y, 1, 1, line)
    }
  }
  return rects
}

const turn = [page(21, 3, 1), page(11, 11, 1), page(11, 11, -1), page(21, 3, -1)]

export function PixelReader({ width = 256 }: { width?: number }) {
  return (
    <svg width={width} height={(width * 46) / 64} viewBox="0 0 64 46" shapeRendering="crispEdges" aria-hidden="true" className="max-w-full">
      <g className="reader-bob">
        {bread()}
        <g className="reader-look-right">{eyes(1)}</g>
        <g className="reader-look-left">{eyes(-1)}</g>
      </g>
      {book()}
      {turn.map((frame, i) => <g key={i} className={`reader-page reader-page-${i}`}>{frame}</g>)}
      {hands()}
    </svg>
  )
}
