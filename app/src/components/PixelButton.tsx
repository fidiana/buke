import type { ComponentProps } from 'react'
import './pixel.css'

type Props = ComponentProps<'button'> & { tone?: string }

export function PixelButton({ className = '', tone = 'bg-pink-300', ...props }: Props) {
  return (
    <div className={`pixel-corners bg-ink p-[3px] ${className}`}>
      <button
        type="button"
        className={`pixel-corners pixel-shade min-h-12 w-full cursor-pointer px-3 text-2xl active:translate-y-0.5 ${tone}`}
        {...props}
      />
    </div>
  )
}
