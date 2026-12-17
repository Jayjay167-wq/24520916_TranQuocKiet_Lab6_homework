import { z } from 'zod'
import { env } from '../config/env.js'
import { signCloudinaryParams } from './cloudinarySignature.js'
import { HttpError } from './httpError.js'

const UploadResponseSchema = z.object({
  secure_url: z.url({ protocol: /^https$/ }),
  public_id: z.string(),
})

type UploadImageInput = {
  buffer: Buffer
  mimeType: string
  folder: string
  publicId: string
}

/** Upload buffer từ server lên Cloudinary (signed, dùng fetch + FormData có sẵn của Node). */
export async function uploadImageBuffer({ buffer, mimeType, folder, publicId }: UploadImageInput) {
  const params = {
    folder,
    invalidate: 'true',
    overwrite: 'true',
    public_id: publicId,
    timestamp: Math.floor(Date.now() / 1000),
  }

  const form = new FormData()
  form.append('file', new Blob([new Uint8Array(buffer)], { type: mimeType }))
  for (const [key, value] of Object.entries(params)) form.append(key, String(value))
  form.append('api_key', env.CLOUDINARY_API_KEY)
  form.append('signature', signCloudinaryParams(params, env.CLOUDINARY_API_SECRET))

  const response = await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`, {
    method: 'POST',
    body: form,
  })
  const parsed = UploadResponseSchema.safeParse(await response.json().catch(() => null))
  if (!response.ok || !parsed.success) {
    throw new HttpError(502, 'UPLOAD_FAILED', 'Cloudinary không nhận file, thử lại sau')
  }
  return { secureUrl: parsed.data.secure_url, publicId: parsed.data.public_id }
}
