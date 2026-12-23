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

  // ChangeStream của Mongoose là EventEmitter, KHÔNG phải async iterable như của MongoDB driver:
  // `for await` qua được typecheck nhưng ném TypeError lúc chạy (AF-18).
  const done = new Promise<void>((resolve, reject) => {
    let queue = Promise.resolve()

    stream.on('change', (change: PostInsertChange) => {
      // Nối hàng đợi để Pusher nhận đúng thứ tự insert. Một lần Pusher lỗi không được làm chết
      // cả stream → chỉ log rồi chạy tiếp.
      queue = queue.then(async () => {
        try {
          await pusher.trigger(POSTS_CHANNEL, POST_INSERTED_EVENT, toPostDto(change.fullDocument))
        } catch (error) {
          console.error('[pusher] trigger thất bại:', error)
        }
      })
    })
    stream.on('error', reject)
    stream.on('close', () => void queue.then(resolve))
  })

  return {
    done,
    close: () => stream.close(),
  }
}
