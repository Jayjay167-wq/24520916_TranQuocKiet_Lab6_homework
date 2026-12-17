import { describe, expect, it } from 'vitest'
import { MAX_UPLOAD_BYTES, validateUploadFile } from './uploadRules.ts'

describe('validateUploadFile', () => {
  it.each(['image/jpeg', 'image/png', 'image/webp'])('nhận %s ≤ 5MB', (type) => {
    expect(validateUploadFile({ type, size: 1024 })).toBeNull()
    expect(validateUploadFile({ type, size: MAX_UPLOAD_BYTES })).toBeNull()
  })

  it('chặn file lớn hơn 5MB', () => {
    expect(validateUploadFile({ type: 'image/png', size: MAX_UPLOAD_BYTES + 1 })).toBe('Ảnh vượt quá 5MB.')
  })

  it.each(['image/gif', 'image/svg+xml', 'application/pdf', ''])('chặn MIME %j', (type) => {
    expect(validateUploadFile({ type, size: 1024 })).toBe('Chỉ nhận ảnh JPEG, PNG hoặc WebP.')
  })

  it('chặn file rỗng', () => {
    expect(validateUploadFile({ type: 'image/jpeg', size: 0 })).toBe('File rỗng.')
  })
})
