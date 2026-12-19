import type { ComponentProps } from 'react'
import './pixel.css'

type Props = ComponentProps<'div'> & { edge?: string; wrap?: string }

/** Box with stepped corners and an outline. `className` styles the fill, `wrap` the outer box. */
export function PixelPanel({ className = '', edge = 'bg-ink', wrap = '', ...props }: Props) {
  return (
    <div className={`pixel-corners p-[3px] ${edge} ${wrap}`}>
      <div className={`pixel-corners pixel-shade h-full ${className}`} {...props} />
    </div>
  )
}
