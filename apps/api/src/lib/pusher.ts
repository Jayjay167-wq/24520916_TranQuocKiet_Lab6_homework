import Pusher from 'pusher'
import { env } from '../config/env.js'

export const pusher = new Pusher({
  appId: env.PUSHER_APP_ID,
  key: env.PUSHER_KEY,
  secret: env.PUSHER_SECRET,
  cluster: env.PUSHER_CLUSTER,
  useTLS: true,
})

export const POSTS_CHANNEL = 'posts'
export const POST_INSERTED_EVENT = 'inserted'
