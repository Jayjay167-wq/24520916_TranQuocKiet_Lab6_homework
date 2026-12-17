import type mongoose from 'mongoose'
import { POST_INSERTED_EVENT, POSTS_CHANNEL, pusher } from './lib/pusher.js'
import { Post, toPostDto, type PostRecord } from './models/Post.js'

type PostInsertChange = mongoose.mongo.ChangeStreamInsertDocument<PostRecord>

/**
 * Nghe insert trên collection posts và đẩy sang Pusher `posts` / `inserted`.
 * Cần MongoDB replica set (Atlas có sẵn).
 */
export function watchPostInserts() {
  const stream = Post.watch<PostRecord, PostInsertChange>([{ $match: { operationType: 'insert' } }])

  const done = (async () => {
    for await (const change of stream) {
      // Một lần Pusher lỗi không được làm chết cả stream → chỉ log rồi chạy tiếp.
      await pusher
        .trigger(POSTS_CHANNEL, POST_INSERTED_EVENT, toPostDto(change.fullDocument))
        .catch((error: unknown) => console.error('[pusher] trigger thất bại:', error))
    }
  })()

  return {
    done,
    close: () => stream.close(),
  }
}
