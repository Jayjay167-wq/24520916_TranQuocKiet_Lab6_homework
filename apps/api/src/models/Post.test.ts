import { describe, expect, it } from 'vitest'
import { Post } from './Post.js'

// Đọc định nghĩa schema, không cần kết nối MongoDB.
describe('Post schema (contract slide 30)', () => {
  const indexes = Post.schema.indexes().map(([fields]) => fields)

  it('timestamps: true → có createdAt / updatedAt', () => {
    expect(Post.schema.get('timestamps')).toBe(true)
    expect(Post.schema.path('createdAt')).toBeDefined()
    expect(Post.schema.path('updatedAt')).toBeDefined()
  })

  it('có index { createdAt: 1 } và compound { authorUid: 1, createdAt: -1 }', () => {
    expect(indexes).toContainEqual({ createdAt: 1 })
    expect(indexes).toContainEqual({ authorUid: 1, createdAt: -1 })
  })

  it('không còn index đơn authorUid thừa (compound đã có prefix authorUid)', () => {
    expect(indexes).not.toContainEqual({ authorUid: 1 })
  })
})
