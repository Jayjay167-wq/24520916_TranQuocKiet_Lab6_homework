import { z } from 'zod'
import type { UploadSignature } from './api.ts'

const CloudinarySuccessSchema = z.object({
  secure_url: z.url({ protocol: /^https$/ }),
  public_id: z.string(),
})

const CloudinaryErrorSchema = z.object({
  error: z.object({ message: z.string() }),
})

export class UploadAbortedError extends Error {
  constructor() {
    super('Đã hủy tải lên.')
    this.name = 'UploadAbortedError'
  }
}

export type CloudinaryUploadResult = {
  secureUrl: string
  publicId: string
}

type UploadOptions = {
  onProgress?: (percent: number) => void
  signal?: AbortSignal
}

/**
 * Upload thẳng file lên Cloudinary (không đi qua server mình).
 * Dùng FormData native + XMLHttpRequest vì fetch chưa có sự kiện tiến độ upload.
 */
export function uploadToCloudinary(
  file: File,
  signature: UploadSignature,
  { onProgress, signal }: UploadOptions = {},
): Promise<CloudinaryUploadResult> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new UploadAbortedError())
      return
    }

    // Đúng các tham số đã ký ở server (folder, timestamp) + api_key, signature, file.
    const form = new FormData()
    form.append('file', file)
    form.append('api_key', signature.apiKey)
    form.append('timestamp', String(signature.timestamp))
    form.append('folder', signature.folder)
    form.append('signature', signature.signature)

    const xhr = new XMLHttpRequest()
    xhr.open('POST', `https://api.cloudinary.com/v1_1/${encodeURIComponent(signature.cloudName)}/image/upload`)
    xhr.responseType = 'json'

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100))
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        const parsed = CloudinarySuccessSchema.safeParse(xhr.response)
        if (parsed.success) {
          onProgress?.(100)
          resolve({ secureUrl: parsed.data.secure_url, publicId: parsed.data.public_id })
        } else {
          reject(new Error('Phản hồi Cloudinary không hợp lệ.'))
        }
        return
      }
      const failure = CloudinaryErrorSchema.safeParse(xhr.response)
      reject(new Error(failure.success ? `Cloudinary từ chối: ${failure.data.error.message}` : `Tải lên thất bại (${xhr.status}).`))
    }
    xhr.onerror = () => reject(new Error('Lỗi mạng khi tải ảnh lên.'))
    xhr.onabort = () => reject(new UploadAbortedError())

    signal?.addEventListener('abort', () => xhr.abort(), { once: true })
    xhr.send(form)
  })
}
