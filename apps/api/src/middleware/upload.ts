import multer from 'multer'
import { HttpError } from '../lib/httpError.js'

export const MAX_AVATAR_BYTES = 5 * 1024 * 1024

/**
 * multer ≥ 2.3, memoryStorage: file nằm trong RAM (req.file.buffer), không ghi đĩa.
 * fileSize 5MB → multer dừng đọc và báo LIMIT_FILE_SIZE (errorHandler đổi thành 400).
 */
export const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AVATAR_BYTES, files: 1, fields: 0 },
}).single('avatar')

export type DetectedImageType = 'image/jpeg' | 'image/png'

// Chữ ký đầu file. PNG dùng đủ 8 byte (89 50 4E 47 0D 0A 1A 0A), chặt hơn 4 byte đầu.
const MAGIC_BYTES: ReadonlyArray<{ type: DetectedImageType; signature: readonly number[] }> = [
  { type: 'image/jpeg', signature: [0xff, 0xd8, 0xff] },
  { type: 'image/png', signature: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
]

/** Nhận dạng ảnh bằng nội dung, không tin `mimetype` / đuôi file do client gửi. */
export function detectImageType(bytes: Uint8Array): DetectedImageType | null {
  const match = MAGIC_BYTES.find(({ signature }) =>
    bytes.length >= signature.length && signature.every((byte, index) => bytes[index] === byte),
  )
  return match?.type ?? null
}

export type ValidatedImage = {
  buffer: Buffer
  mimeType: DetectedImageType
  size: number
}

/** Dùng sau avatarUpload: thiếu file hoặc sai magic bytes → 400. */
export function requireImageFile(file: Express.Multer.File | undefined): ValidatedImage {
  if (!file) throw new HttpError(400, 'FILE_REQUIRED', 'Thiếu file ảnh ở field "avatar"')

  const mimeType = detectImageType(file.buffer)
  if (!mimeType) throw new HttpError(400, 'INVALID_FILE_TYPE', 'Nội dung file không phải ảnh JPEG hoặc PNG')

  return { buffer: file.buffer, mimeType, size: file.size }
}
