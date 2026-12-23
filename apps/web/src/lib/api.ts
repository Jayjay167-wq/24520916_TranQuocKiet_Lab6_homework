import { z } from 'zod'
import { PostSchema, type Post } from '../types/post.ts'
import { auth } from './firebase.ts'

const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

// Dạng lỗi do errorHandler của apps/api trả về.
const ApiErrorBodySchema = z.object({
  message: z.string().optional(),
  issues: z.array(z.object({ message: z.string() })).optional(),
})

async function getIdToken(): Promise<string> {
  const user = auth?.currentUser
  if (!user) throw new ApiError(401, 'Bạn cần đăng nhập để thực hiện thao tác này.')
  return user.getIdToken()
}

async function postJson<T>(path: string, body: unknown, schema: z.ZodType<T>): Promise<T> {
  if (!API_URL) throw new Error('Thiếu VITE_API_URL trong apps/web/.env.local')

  const token = await getIdToken()
  // fetch chỉ reject khi không tới được server (mất mạng, API tắt, CORS) → đổi "Failed to fetch" thành câu dễ hiểu.
  const response = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  }).catch(() => {
    throw new ApiError(0, 'Không kết nối được máy chủ, kiểm tra mạng rồi thử lại.')
  })
  const data: unknown = await response.json().catch(() => null)

  if (!response.ok) {
    const parsed = ApiErrorBodySchema.safeParse(data)
    const message = parsed.success ? (parsed.data.issues?.[0]?.message ?? parsed.data.message) : undefined
    throw new ApiError(response.status, message ?? `Máy chủ trả lỗi ${response.status}.`)
  }
  return schema.parse(data)
}

/** Response của POST /api/v2/media/sign — không bao giờ chứa API secret. */
export const UploadSignatureSchema = z.object({
  timestamp: z.number().int().positive(),
  signature: z.string().regex(/^[a-f0-9]{40}$/),
  folder: z.string().min(1),
  apiKey: z.string().min(1),
  cloudName: z.string().min(1),
})
export type UploadSignature = z.infer<typeof UploadSignatureSchema>

export function requestUploadSignature(file: { type: string; size: number }): Promise<UploadSignature> {
  return postJson('/api/v2/media/sign', { mimeType: file.type, size: file.size }, UploadSignatureSchema)
}

export type CreatePostInput = {
  caption: string
  mediaUrl?: string
}

export function createPost(input: CreatePostInput): Promise<Post> {
  return postJson('/api/v2/posts', input, PostSchema)
}
