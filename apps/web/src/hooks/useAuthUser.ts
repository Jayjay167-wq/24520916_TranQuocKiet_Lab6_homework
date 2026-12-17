import { useEffect, useState } from 'react'
import { onAuthStateChanged, type User } from 'firebase/auth'
import { auth, firebaseConfigError } from '../lib/firebase.ts'

export type AuthState =
  | { status: 'loading' }
  | { status: 'signed-in'; user: User }
  | { status: 'signed-out' }
  /** Thiếu env Firebase: trang vẫn chạy, chỉ tắt đăng nhập. */
  | { status: 'unavailable'; reason: string }

/**
 * Theo dõi user đăng nhập. Listener chỉ được gắn MỘT lần khi component mount
 * (deps `[]`), không phụ thuộc vào state của form → gõ phím không subscribe lại.
 * Lưu ý: ở dev, StrictMode cố ý mount → unmount → mount nên sẽ thấy 2 lần
 * "subscribe" + 1 lần "unsubscribe" lúc tải trang; đó là hành vi bình thường.
 */
export function useAuthUser(): AuthState {
  const [state, setState] = useState<AuthState>(() =>
    auth ? { status: 'loading' } : { status: 'unavailable', reason: firebaseConfigError ?? 'Firebase chưa được cấu hình' },
  )

  useEffect(() => {
    if (!auth) return
    if (import.meta.env.DEV) console.debug('[useAuthUser] subscribe onAuthStateChanged')

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setState(user ? { status: 'signed-in', user } : { status: 'signed-out' })
    })

    return () => {
      if (import.meta.env.DEV) console.debug('[useAuthUser] unsubscribe')
      unsubscribe()
    }
  }, [])

  return state
}
