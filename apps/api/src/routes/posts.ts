import { Router } from 'express'
import { z } from 'zod'
import { requireAuthUser, verifyFirebaseToken } from '../middleware/auth.js'
import { Post, toPostDto, type PostRecord } from '../models/Post.js'

const ListPostsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  // Phân trang theo con trỏ: lấy các bài cũ hơn mốc này.
  before: z.iso.datetime({ offset: true }).optional(),
})

// strictObject: client không tự gửi được authorUid / username (lấy từ token).
export const CreatePostBodySchema = z
  .strictObject({
    caption: z.string().trim().max(2200, { error: 'Caption tối đa 2200 ký tự' }).default(''),
    mediaUrl: z
      .url({ protocol: /^https$/, hostname: /^res\.cloudinary\.com$/, error: 'mediaUrl phải là URL https của Cloudinary' })
      .optional(),
  })
  .refine((body) => body.caption !== '' || body.mediaUrl !== undefined, {
    error: 'Cần ít nhất caption hoặc mediaUrl',
    path: ['caption'],
  })

export const postsRouter = Router()

postsRouter.get('/', async (req, res) => {
  const { limit, before } = ListPostsQuerySchema.parse(req.query)
  const filter = before ? { createdAt: { $lt: new Date(before) } } : {}

  const posts = await Post.find(filter).sort({ createdAt: -1 }).limit(limit).lean<PostRecord[]>()
  res.json({ posts: posts.map(toPostDto) })
})

// Token check đứng trước validate: không token → 401 dù body đúng hay sai.
postsRouter.post('/', verifyFirebaseToken, async (req, res) => {
  const user = requireAuthUser(req)
  const body = CreatePostBodySchema.parse(req.body)

  const post = await Post.create({
    authorUid: user.uid,
    username: user.username,
    caption: body.caption,
    ...(body.mediaUrl ? { mediaUrl: body.mediaUrl } : {}),
  })
  // Pusher event sẽ do change stream bắn, FE dedupe theo _id nên không bị trùng card.
  res.status(201).json(toPostDto(post.toObject()))
})
