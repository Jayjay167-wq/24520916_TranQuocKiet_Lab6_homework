import type { FeedPost, Post } from '../types/post.ts'
import { createPost, requestUploadSignature } from './api.ts'
import { UploadAbortedError, uploadToCloudinary } from './cloudinaryUpload.ts'

type Author = {
  uid: string
  displayName: string | null
  email: string | null
}

let tempSequence = 0

/** Cùng quy tắc với toUsername() ở apps/api/src/middleware/auth.ts để tên không đổi khi card thật thay vào. */
function toUsername({ uid, displayName, email }: Author): string {
  const raw = displayName?.trim() || (email?.split('@')[0] ?? '')
  return raw.replace(/[^a-zA-Z0-9_.]/g, '').slice(0, 30) || `user_${uid.slice(0, 8)}`
}

/** Card tạm hiện ngay khi bấm Đăng. Id `temp-…` không phải ObjectId nên không bao giờ trùng `_id` của server. */
export function createOptimisticPost(
  author: Author,
  { caption, previewUrl }: { caption: string; previewUrl?: string },
): FeedPost {
  tempSequence += 1
  return {
    _id: `temp-${Date.now()}-${tempSequence}`,
    authorUid: author.uid,
    username: toUsername(author),
    caption,
    ...(previewUrl ? { mediaUrl: previewUrl } : {}),
    likeCount: 0,
    verified: false,
    createdAt: new Date().toISOString(),
    pending: true,
  }
}

export type PublishEvidenceInput = {
  caption: string
  file?: File
  /** 0–100 khi đang tải ảnh; 100 nghĩa là ảnh đã lên, đang lưu bài. */
  onProgress?: (percent: number) => void
  signal?: AbortSignal
}

// Ảnh đã lên Cloudinary nhưng POST /posts lỗi: lần bấm Đăng lại dùng luôn URL cũ, không tải lại và không để file mồ côi.
const uploadedUrls = new WeakMap<File, string>()

async function uploadOnce(file: File, { onProgress, signal }: PublishEvidenceInput): Promise<string> {
  const existing = uploadedUrls.get(file)
  if (existing) return existing

  const signature = await requestUploadSignature(file)
  const { secureUrl } = await uploadToCloudinary(file, signature, { onProgress, signal })
  uploadedUrls.set(file, secureUrl)
  return secureUrl
}

/** Xin chữ ký → tải ảnh thẳng lên Cloudinary → POST /api/v2/posts. Trả về bài thật từ server. */
export async function publishEvidence(input: PublishEvidenceInput): Promise<Post> {
  const mediaUrl = input.file ? await uploadOnce(input.file, input) : undefined
  // Hủy đúng lúc ảnh vừa lên xong: vẫn kịp dừng trước khi tạo bài.
  if (input.signal?.aborted) throw new UploadAbortedError()
  input.onProgress?.(100)
  return createPost({ caption: input.caption, ...(mediaUrl ? { mediaUrl } : {}) })
}
