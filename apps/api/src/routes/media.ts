import { Router } from 'express'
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

export type SignUploadResponse = {
  timestamp: number
  signature: string
  folder: string
  apiKey: string
  cloudName: string
}

export const mediaRouter = Router()

// Token → validate → ký. Secret chỉ đọc từ env server, response không bao giờ chứa nó.
mediaRouter.post('/sign', verifyFirebaseToken, (req, res) => {
  const user = requireAuthUser(req)
  SignUploadBodySchema.parse(req.body)

  const timestamp = Math.floor(Date.now() / 1000)
  // Mỗi user một thư mục con → dễ truy vết / dọn file.
  const folder = `${env.CLOUDINARY_UPLOAD_FOLDER}/${user.uid}`
  const signature = signCloudinaryParams({ folder, timestamp }, env.CLOUDINARY_API_SECRET)

  const body: SignUploadResponse = {
    timestamp,
    signature,
    folder,
    apiKey: env.CLOUDINARY_API_KEY,
    cloudName: env.CLOUDINARY_CLOUD_NAME,
  }
  res.json(body)
})
