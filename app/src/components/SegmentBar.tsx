import './pixel.css'

type Props = { value: number; max: number; segments: number; label: string; fill?: string; height?: string }

export function SegmentBar({ value, max, segments, label, fill = 'bg-pink-500', height = 'h-6' }: Props) {
  const filled = Math.min(segments, Math.round((value / max) * segments))
  return (
    <div className="pixel-notch bg-ink p-[3px]">
      <div
        role="meter"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
        className="pixel-notch flex gap-[3px] bg-cream p-[3px]"
      >
        {Array.from({ length: segments }, (_, i) => (
          <span key={i} className={`pixel-block flex-1 ${height} ${fill} ${i < filled ? '' : 'opacity-25'}`} />
        ))}
      </div>
    </div>
  )
}
