import { useRef, type KeyboardEvent } from 'react'

type TabListProps<T extends string> = {
  label: string
  tabs: ReadonlyArray<{ id: T; label: string }>
  selected: T
  onSelect: (id: T) => void
}

export const tabId = (id: string) => `tab-${id}`
export const panelId = (id: string) => `panel-${id}`

/** Tabs theo WAI-ARIA APG: Tab dừng ở tab đang chọn, ←/→/Home/End chuyển tab và mở luôn. */
export function TabList<T extends string>({ label, tabs, selected, onSelect }: TabListProps<T>) {
  const buttons = useRef<Array<HTMLButtonElement | null>>([])

  function handleKeyDown(event: KeyboardEvent, index: number) {
    const target = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key]
    const tab = target === undefined ? undefined : tabs[target]
    if (target === undefined || !tab) return
    event.preventDefault()
    buttons.current[target]?.focus()
    onSelect(tab.id)
  }

  return (
    <div className="app-tabs" role="tablist" aria-label={label}>
      {tabs.map((tab, index) => (
        <button
          key={tab.id}
          ref={(element) => {
            buttons.current[index] = element
          }}
          type="button"
          role="tab"
          id={tabId(tab.id)}
          aria-selected={tab.id === selected}
          aria-controls={panelId(tab.id)}
          tabIndex={tab.id === selected ? 0 : -1}
          onKeyDown={(event) => handleKeyDown(event, index)}
          onClick={() => onSelect(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}
