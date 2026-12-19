import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon.tsx'
import { PixelPanel } from './PixelPanel.tsx'

export type Tab = 'home' | 'nutrition' | 'progress'

const tabs: [Tab, string, IconName][] = [
  ['home', 'HOME', 'home'],
  ['nutrition', 'NUTRITION', 'carrot'],
  ['progress', 'PROGRESS', 'trophy'],
]

type Props = { tab: Tab; onTab: (tab: Tab) => void; action: ReactNode; children: ReactNode }

export function Shell({ tab, onTab, action, children }: Props) {
  return (
    <div className="mx-auto flex h-dvh max-w-md flex-col gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <header className="flex min-h-12 items-center gap-2">
        <Icon name="bread" size={52} />
        <h1 className="m-0 flex-1 text-6xl font-normal leading-none">Bukë</h1>
      </header>
      <main className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto [scrollbar-width:none]">{children}</main>
      {action}
      <nav>
        <PixelPanel className="grid grid-cols-3 gap-1 bg-cream p-1">
          {tabs.map(([id, label, icon]) => (
            <button key={id} type="button" onClick={() => onTab(id)} aria-current={id === tab ? 'page' : undefined}
              className={`flex cursor-pointer flex-col items-center rounded-md py-1 text-lg leading-none ${id === tab ? 'bg-pink-100' : ''}`}>
              <Icon name={icon} size={28} />
              {label}
            </button>
          ))}
        </PixelPanel>
      </nav>
    </div>
  )
}
