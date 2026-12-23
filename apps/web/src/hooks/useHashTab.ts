import { useCallback, useSyncExternalStore } from 'react'

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

/** Tab đang mở nằm ở URL (#id) → gửi link thẳng tới một tab được, nút Back dùng được. Hash lạ thì về tab đầu. */
export function useHashTab<T extends string>(tabs: readonly [T, ...T[]]): [T, (tab: T) => void] {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash.slice(1))
  const select = useCallback((tab: T) => {
    window.location.hash = tab
  }, [])
  return [tabs.find((tab) => tab === hash) ?? tabs[0], select]
}
