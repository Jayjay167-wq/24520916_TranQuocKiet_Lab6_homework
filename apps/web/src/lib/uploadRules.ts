/** Luật upload phía client — khớp với Zod schema của POST /api/v2/media/sign. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024
export const ALLOWED_UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

export type AllowedUploadType = (typeof ALLOWED_UPLOAD_TYPES)[number]

function isAllowedType(type: string): type is AllowedUploadType {
  return (ALLOWED_UPLOAD_TYPES as readonly string[]).includes(type)
}

/** Trả về thông báo lỗi tiếng Việt, hoặc null nếu file hợp lệ. Chặn sớm để khỏi xin chữ ký vô ích. */
export function validateUploadFile(file: { type: string; size: number }): string | null {
  if (!isAllowedType(file.type)) return 'Chỉ nhận ảnh JPEG, PNG hoặc WebP.'
  if (file.size === 0) return 'File rỗng.'
  if (file.size > MAX_UPLOAD_BYTES) return 'Ảnh vượt quá 5MB.'
  return null
}
