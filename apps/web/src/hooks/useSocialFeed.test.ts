import { describe, expect, it } from 'vitest'
import type { FeedPost, Post } from '../types/post.ts'
import { createFeedState, feedReducer, mergeIncomingPost, type FeedState } from './feedReducer.ts'

const existingPost: Post = {
  _id: '6759b2000000000000000001',
  authorUid: 'uid-minh',
  username: 'minh.qa',
  caption: 'Bài có sẵn',
  likeCount: 0,
  verified: false,
  createdAt: '2026-12-11T05:15:00.000Z',
}

// Payload thô giống Pusher gửi xuống (chưa có field default).
const incomingPayload = {
  _id: '6759b2000000000000000099',
  authorUid: 'uid-lan',
  username: 'lan_dev',
  caption: 'Bài mới realtime',
  createdAt: '2026-12-11T07:00:00.000Z',
}

describe('mergeIncomingPost', () => {
  it('prepend bài hợp lệ lên đầu và điền giá trị default', () => {
    const { posts, result } = mergeIncomingPost([existingPost], incomingPayload)

    expect(result).toBe('added')
    expect(posts).toHaveLength(2)
    expect(posts[0]?._id).toBe(incomingPayload._id)
    expect(posts[0]?.likeCount).toBe(0)
    expect(posts[1]).toBe(existingPost)
  })

  it('bỏ qua bài trùng _id và giữ nguyên reference mảng', () => {
    const before = [existingPost]
    const { posts, result } = mergeIncomingPost(before, { ...existingPost, caption: 'bản sửa' })

    expect(result).toBe('duplicate')
    expect(posts).toBe(before)
  })

  const invalidPayloads: Array<[label: string, payload: unknown]> = [
    ['null', null],
    ['chuỗi JSON thô', JSON.stringify(incomingPayload)],
    ['thiếu _id', { ...incomingPayload, _id: undefined }],
    ['_id không phải ObjectId', { ...incomingPayload, _id: 'abc' }],
    ['createdAt sai định dạng', { ...incomingPayload, createdAt: 'hôm nay' }],
    ['mediaUrl không phải https', { ...incomingPayload, mediaUrl: 'javascript:alert(1)' }],
  ]

  it.each(invalidPayloads)('bỏ payload sai schema: %s', (_label, payload) => {
    const before = [existingPost]
    const { posts, result } = mergeIncomingPost(before, payload)

    expect(result).toBe('invalid')
    expect(posts).toBe(before)
  })
})

describe('feedReducer', () => {
  it('cùng một event bắn 2 lần thì chỉ có 1 card', () => {
    let state = createFeedState([existingPost])
    state = feedReducer(state, { type: 'inserted', payload: incomingPayload })
    state = feedReducer(state, { type: 'inserted', payload: incomingPayload })

    expect(state.posts).toHaveLength(2)
    expect(state.posts.filter((post) => post._id === incomingPayload._id)).toHaveLength(1)
  })

  it('event trùng _id trả lại đúng state cũ (không re-render)', () => {
    const state = createFeedState([existingPost])
    expect(feedReducer(state, { type: 'inserted', payload: existingPost })).toBe(state)
  })

  it('payload sai schema không thêm card nhưng tăng rejectedCount', () => {
    const state = createFeedState([existingPost])
    const next = feedReducer(state, { type: 'inserted', payload: { foo: 'bar' } })

    expect(next.posts).toBe(state.posts)
    expect(next.rejectedCount).toBe(1)
  })

  it('xen kẽ hợp lệ / trùng / sai: bài mới nhất ở đầu, không nhân đôi', () => {
    const second = { ...incomingPayload, _id: '6759b20000000000000000aa', caption: 'Bài thứ hai' }
    let state = createFeedState([existingPost])
    for (const payload of [incomingPayload, { bad: true }, second, incomingPayload, existingPost]) {
      state = feedReducer(state, { type: 'inserted', payload })
    }

    expect(state.posts.map((post) => post._id)).toEqual([second._id, incomingPayload._id, existingPost._id])
    expect(state.rejectedCount).toBe(1)
  })

  it('bài đã có trong feed rồi Pusher bắn về cùng _id: chỉ 1 card', () => {
    const created: Post = { ...incomingPayload, likeCount: 0, verified: false }
    let state = createFeedState([existingPost])
    state = feedReducer(state, { type: 'inserted', payload: created })
    const afterLocal = state
    // Payload Pusher là JSON thô từ change stream (có updatedAt, không có field default).
    state = feedReducer(state, {
      type: 'inserted',
      payload: { ...incomingPayload, updatedAt: incomingPayload.createdAt },
    })

    expect(state).toBe(afterLocal)
    expect(state.posts.map((post) => post._id)).toEqual([incomingPayload._id, existingPost._id])
  })
})

describe('optimistic update', () => {
  const TEMP_ID = 'temp-1'
  const saved: Post = { ...incomingPayload, likeCount: 0, verified: false }
  const optimistic: FeedPost = { ...saved, _id: TEMP_ID, mediaUrl: 'blob:http://localhost/anh', pending: true }
  const ids = (state: FeedState) => state.posts.map((post) => post._id)
  const start = () => feedReducer(createFeedState([existingPost]), { type: 'optimistic-added', post: optimistic })

  it('card tạm hiện ngay ở đầu feed, đánh dấu pending', () => {
    const state = start()
    expect(ids(state)).toEqual([TEMP_ID, existingPost._id])
    expect(state.posts[0]?.pending).toBe(true)
  })

  it('server trả về trước, Pusher sau: 1 card, hết pending', () => {
    let state = feedReducer(start(), { type: 'optimistic-confirmed', tempId: TEMP_ID, post: saved })
    state = feedReducer(state, { type: 'inserted', payload: incomingPayload })

    expect(ids(state)).toEqual([saved._id, existingPost._id])
    expect(state.posts[0]?.pending).toBeUndefined()
  })

  it('Pusher tới TRƯỚC response: không lúc nào có 2 card', () => {
    let state = feedReducer(start(), { type: 'inserted', payload: incomingPayload })
    expect(ids(state)).toEqual([TEMP_ID, existingPost._id])

    state = feedReducer(state, { type: 'optimistic-confirmed', tempId: TEMP_ID, post: saved })
    expect(ids(state)).toEqual([saved._id, existingPost._id])
    expect(state.heldPosts).toEqual([])
  })

  it('lỗi → rollback: feed trở lại như cũ', () => {
    const state = feedReducer(start(), { type: 'optimistic-failed', tempId: TEMP_ID })
    expect(ids(state)).toEqual([existingPost._id])
  })

  it('mất response nhưng server đã lưu (Pusher đã báo): gỡ card tạm, giữ bài thật', () => {
    let state = feedReducer(start(), { type: 'inserted', payload: incomingPayload })
    state = feedReducer(state, { type: 'optimistic-failed', tempId: TEMP_ID })
    expect(ids(state)).toEqual([saved._id, existingPost._id])
  })

  it('bài của người khác vẫn hiện ngay trong lúc mình đang đăng, card mình giữ đúng chỗ', () => {
    const other = { ...incomingPayload, _id: '6759b20000000000000000bb', authorUid: 'uid-khac' }
    let state = feedReducer(start(), { type: 'inserted', payload: other })
    expect(ids(state)).toEqual([other._id, TEMP_ID, existingPost._id])

    state = feedReducer(state, { type: 'optimistic-confirmed', tempId: TEMP_ID, post: saved })
    expect(ids(state)).toEqual([other._id, saved._id, existingPost._id])
  })
})
