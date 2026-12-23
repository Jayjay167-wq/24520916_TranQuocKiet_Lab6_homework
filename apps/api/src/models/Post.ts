import mongoose, { type InferSchemaType } from 'mongoose'

const postSchema = new mongoose.Schema(
  {
    authorUid: { type: String, required: true },
    username: { type: String, required: true, trim: true, maxlength: 30 },
    caption: { type: String, default: '', trim: true, maxlength: 2200 },
    mediaUrl: { type: String },
  },
  { timestamps: true, versionKey: false },
)

// Contract slide 30: index { createdAt: 1 }. MongoDB duyệt index một trường theo cả hai chiều,
// nên vẫn phục vụ được feed sort({ createdAt: -1 }) và con trỏ `before`.
postSchema.index({ createdAt: 1 })
// "Bài của một user, mới nhất trước" (trang cá nhân). Prefix authorUid thay luôn index đơn authorUid cũ.
postSchema.index({ authorUid: 1, createdAt: -1 })

export type PostRecord = InferSchemaType<typeof postSchema> & { _id: mongoose.Types.ObjectId }

export const Post = mongoose.model('Post', postSchema)

/** Dạng JSON gửi cho client (REST + Pusher), khớp PostSchema ở apps/web. */
export type PostDto = {
  _id: string
  authorUid: string
  username: string
  caption: string
  mediaUrl?: string
  createdAt: string
  updatedAt: string
}

export function toPostDto(post: PostRecord): PostDto {
  return {
    _id: post._id.toString(),
    authorUid: post.authorUid,
    username: post.username,
    caption: post.caption,
    // null/undefined → bỏ hẳn field, vì FE dùng z.url().optional() (không nhận null).
    ...(post.mediaUrl ? { mediaUrl: post.mediaUrl } : {}),
    createdAt: post.createdAt.toISOString(),
    updatedAt: post.updatedAt.toISOString(),
  }
}
