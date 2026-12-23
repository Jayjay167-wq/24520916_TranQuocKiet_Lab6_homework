import { useEffect, useReducer, useState } from 'react'
import Pusher from 'pusher-js'
import { matchdayReducer, type MatchdayAction, type MatchdayState } from './matchday.ts'

const CHANNEL_NAME = 'mandan'
const EVENT_NAME = 'matchday'

const PUSHER_KEY = import.meta.env.VITE_PUSHER_KEY
const PUSHER_CLUSTER = import.meta.env.VITE_PUSHER_CLUSTER

/** Dữ liệu ban đầu, rồi cập nhật theo Pusher `mandan` / `matchday` nếu có key. Payload sai schema thì bỏ qua. */
export function useMatchday(initial: MatchdayState): {
  state: MatchdayState
  dispatch: (action: MatchdayAction) => void
  connection: string
} {
  const [state, dispatch] = useReducer(matchdayReducer, initial)
  const [connection, setConnection] = useState(PUSHER_KEY && PUSHER_CLUSTER ? 'initialized' : 'disabled')

  useEffect(() => {
    if (!PUSHER_KEY || !PUSHER_CLUSTER) return

    const pusher = new Pusher(PUSHER_KEY, { cluster: PUSHER_CLUSTER })
    const channel = pusher.subscribe(CHANNEL_NAME)
    const handleMatchday = (payload: unknown) => dispatch({ type: 'matchday', payload })
    const handleStateChange = ({ current }: { current: string }) => setConnection(current)

    channel.bind(EVENT_NAME, handleMatchday)
    pusher.connection.bind('state_change', handleStateChange)

    return () => {
      channel.unbind_all()
      pusher.connection.unbind('state_change', handleStateChange)
      pusher.unsubscribe(CHANNEL_NAME)
      pusher.disconnect()
    }
  }, [])

  return { state, dispatch, connection }
}
