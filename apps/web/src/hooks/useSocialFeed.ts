import { useCallback, useEffect, useReducer, useState } from 'react'
import Pusher from 'pusher-js'
import type { Post } from '../types/post.ts'
import { createFeedState, feedReducer } from './feedReducer.ts'

const CHANNEL_NAME = 'posts'
const EVENT_NAME = 'inserted'

// Hằng số module: không đưa vào deps nên effect chỉ chạy 1 lần.
const PUSHER_KEY = import.meta.env.VITE_PUSHER_KEY
const PUSHER_CLUSTER = import.meta.env.VITE_PUSHER_CLUSTER

export type FeedConnection = 'disabled' | 'initialized' | 'connecting' | 'connected' | 'unavailable' | 'failed' | 'disconnected'

export type SocialFeed = {
  posts: readonly Post[]
  rejectedCount: number
  connection: FeedConnection
  /** Đưa bài vừa đăng vào feed ngay; đi qua cùng reducer nên Pusher bắn lại cùng _id sẽ bị bỏ. */
  addPost: (post: Post) => void
}

/**
 * Feed realtime: nghe Pusher channel `posts`, event `inserted`.
 * Payload được safeParse qua PostSchema trong reducer; sai thì bỏ, trùng `_id` thì bỏ qua.
 */
export function useSocialFeed(initialPosts: readonly Post[] = []): SocialFeed {
  const [state, dispatch] = useReducer(feedReducer, initialPosts, createFeedState)
  const [connection, setConnection] = useState<FeedConnection>(
    PUSHER_KEY && PUSHER_CLUSTER ? 'initialized' : 'disabled',
  )

  const addPost = useCallback((post: Post) => {
    dispatch({ type: 'inserted', payload: post })
  }, [])

  useEffect(() => {
    if (!PUSHER_KEY || !PUSHER_CLUSTER) return

    const pusher = new Pusher(PUSHER_KEY, { cluster: PUSHER_CLUSTER })
    const channel = pusher.subscribe(CHANNEL_NAME)

    const handleInserted = (payload: unknown) => {
      dispatch({ type: 'inserted', payload })
    }
    const handleStateChange = (states: { previous: string; current: string }) => {
      setConnection(states.current as FeedConnection)
    }

    channel.bind(EVENT_NAME, handleInserted)
    pusher.connection.bind('state_change', handleStateChange)

    return () => {
      channel.unbind_all()
      pusher.connection.unbind('state_change', handleStateChange)
      pusher.unsubscribe(CHANNEL_NAME)
      pusher.disconnect()
    }
  }, [])

  return { posts: state.posts, rejectedCount: state.rejectedCount, connection, addPost }
}
