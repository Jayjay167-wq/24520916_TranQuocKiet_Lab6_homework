import { z } from 'zod'

/** ObjectId của MongoDB: 24 ký tự hex. */
export const ObjectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, { error: '_id không phải ObjectId hợp lệ' })

/** Bài đăng bằng chứng trong feed — payload từ GET /api/v2/posts và Pusher `posts`/`inserted`. */
export const PostSchema = z.object({
  _id: ObjectIdSchema,
  authorUid: z.string().min(1),
  username: z.string().trim().min(1).max(30),
  caption: z.string().max(2200),
  mediaUrl: z.url({ protocol: /^https$/ }).optional(),
  likeCount: z.number().int().nonnegative().default(0),
  verified: z.boolean().default(false),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }).optional(),
})

export const PostListSchema = z.array(PostSchema)

/** Story 24h ở StoriesStrip. */
export const StorySchema = z.object({
  _id: ObjectIdSchema,
  authorUid: z.string().min(1),
  username: z.string().trim().min(1).max(30),
  avatarUrl: z.url({ protocol: /^https$/ }).optional(),
  mediaUrl: z.url({ protocol: /^https$/ }),
  seen: z.boolean().default(false),
  expiresAt: z.iso.datetime({ offset: true }),
})

export const StoryListSchema = z.array(StorySchema)

/** Type suy ra từ schema — không viết interface tay để tránh lệch với runtime. */
export type Post = z.infer<typeof PostSchema>
/**
 * Bài hiển thị trong feed. `pending: true` là card tạm của optimistic update: `_id` là id tạm
 * (`temp-…`, không phải ObjectId) và `mediaUrl` là blob: URL của ảnh trên máy, nên không parse qua PostSchema.
 */
export type FeedPost = Post & { pending?: boolean }
/** Dạng dữ liệu trước khi parse (các field có default là optional). */
export type PostInput = z.input<typeof PostSchema>
export type Story = z.infer<typeof StorySchema>
