import { Router, type RequestHandler } from 'express'
import { z } from 'zod'
import { env } from '../config/env.js'
import { signCloudinaryParams } from '../lib/cloudinarySignature.js'
import { requireAuthUser, verifyFirebaseToken } from '../middleware/auth.js'

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024
export const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

export const SignUploadBodySchema = z.strictObject({
  mimeType: z.enum(ALLOWED_MIME_TYPES, { error: 'Chỉ nhận image/jpeg, image/png hoặc image/webp' }),
  size: z
    .number({ error: 'size phải là số byte' })
    .int()
    .positive({ error: 'File rỗng' })
    .max(MAX_UPLOAD_BYTES, { error: 'File vượt quá 5MB' }),
})

/** Contract slide 30: mọi ảnh feed vào đúng folder này. */
export const EVIDENCE_FOLDER = 'evidence-feed'
/**
 * Contract slide 30: TTL 1 giờ. Cloudinary tự từ chối chữ ký có `timestamp` cũ hơn 1 giờ,
 * nên ttl báo cho client đúng thời hạn thật của chữ ký (không phải giá trị trang trí).
 */
export const SIGNATURE_TTL_SECONDS = 3600

export type SignUploadResponse = {
  timestamp: number
  signature: string
  folder: typeof EVIDENCE_FOLDER
  apiKey: string
  cloudName: string
  ttl: typeof SIGNATURE_TTL_SECONDS
}

const signUpload: RequestHandler = (req, res) => {
  requireAuthUser(req)
  SignUploadBodySchema.parse(req.body)

  const timestamp = Math.floor(Date.now() / 1000)
  const signature = signCloudinaryParams({ folder: EVIDENCE_FOLDER, timestamp }, env.CLOUDINARY_API_SECRET)

  const body: SignUploadResponse = {
    signature,
    timestamp,
    folder: EVIDENCE_FOLDER,
    apiKey: env.CLOUDINARY_API_KEY,
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    ttl: SIGNATURE_TTL_SECONDS,
  }
  res.json(body)
}

export const mediaRouter = Router()

// Token → validate → ký. Secret chỉ đọc từ env server, response không bao giờ chứa nó.
mediaRouter.post('/sign', verifyFirebaseToken, signUpload)
// Tên route trong code mẫu slide 30; cùng handler, giữ /sign cho client hiện tại.
mediaRouter.post('/sign-cloudinary', verifyFirebaseToken, signUpload)
