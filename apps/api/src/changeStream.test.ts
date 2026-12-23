import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Types } from 'mongoose'
import { watchPostInserts } from './changeStream.js'
import { pusher } from './lib/pusher.js'
import { Post } from './models/Post.js'

/** Thay stream của MongoDB driver; lớp ChangeStream của Mongoose bọc ngoài vẫn là bản thật. */
class FakeDriverStream extends EventEmitter {
  close = vi.fn(async () => {
    this.emit('close')
  })
}

function insertOf(caption: string) {
  const now = new Date('2026-12-23T15:00:00.000Z')
  const fullDocument = { _id: new Types.ObjectId(), authorUid: 'u1', username: 'himass', caption, createdAt: now, updatedAt: now }
  return { operationType: 'insert', fullDocument }
}

describe('watchPostInserts', () => {
  let driver: FakeDriverStream

  beforeEach(() => {
    driver = new FakeDriverStream()
    // Bỏ hàng đợi "chờ kết nối" của Mongoose để watch() mở stream giả ngay.
    Object.assign(Post.collection, { buffer: false })
    vi.spyOn(Post.collection, 'watch').mockReturnValue(driver as never)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('đẩy mỗi insert sang Pusher theo đúng thứ tự', async () => {
    const trigger = vi.spyOn(pusher, 'trigger').mockResolvedValue({} as never)
    const watcher = watchPostInserts()
    driver.emit('change', insertOf('một'))
    driver.emit('change', insertOf('hai'))
    await watcher.close()
    await watcher.done

    expect(trigger.mock.calls.map(([channel, event, data]) => [channel, event, (data as { caption: string }).caption])).toEqual([
      ['posts', 'inserted', 'một'],
      ['posts', 'inserted', 'hai'],
    ])
  })

  it('Pusher lỗi một lần không làm dừng stream', async () => {
    const trigger = vi.spyOn(pusher, 'trigger').mockRejectedValueOnce(new Error('pusher down')).mockResolvedValue({} as never)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const watcher = watchPostInserts()
    driver.emit('change', insertOf('một'))
    driver.emit('change', insertOf('hai'))
    await watcher.close()
    await watcher.done

    expect(trigger).toHaveBeenCalledTimes(2)
  })

  it('stream lỗi thì done reject để index.ts log lại', async () => {
    const watcher = watchPostInserts()
    const done = expect(watcher.done).rejects.toThrow('mất quyền')
    driver.emit('error', new Error('mất quyền'))
    await done
  })
})
