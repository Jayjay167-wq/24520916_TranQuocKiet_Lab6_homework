import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../app.js'
import { uploadImageBuffer } from '../lib/cloudinaryUpload.js'
import { avatarFileFilter, detectImageType, MAX_AVATAR_BYTES } from '../middleware/upload.js'
import { AUTH_HEADER, EXE_BYTES, JPEG_BYTES, PNG_BYTES, TEST_USER } from '../test/helpers.js'

vi.mock('../lib/cloudinaryUpload.js', () => ({ uploadImageBuffer: vi.fn() }))

const ENDPOINT = '/api/v2/users/me/avatar'
const app = createApp()
const uploadMock = vi.mocked(uploadImageBuffer)

beforeEach(() => {
  uploadMock.mockReset()
  uploadMock.mockResolvedValue({
    secureUrl: `https://res.cloudinary.com/test-cloud/image/upload/lab6/evidence/avatars/${TEST_USER.uid}.png`,
    publicId: `lab6/evidence/avatars/${TEST_USER.uid}`,
  })
})

describe('detectImageType (magic bytes)', () => {
  it('nhận JPEG FF D8 FF và PNG 89 50 4E 47 …', () => {
    expect(detectImageType(JPEG_BYTES)).toBe('image/jpeg')
    expect(detectImageType(PNG_BYTES)).toBe('image/png')
  })

  it('từ chối exe, file rỗng, file cụt', () => {
    expect(detectImageType(EXE_BYTES)).toBeNull()
    expect(detectImageType(new Uint8Array())).toBeNull()
    expect(detectImageType(Uint8Array.from([0xff, 0xd8]))).toBeNull()
    expect(detectImageType(Uint8Array.from([0x89, 0x50, 0x4e, 0x47]))).toBeNull()
  })
})

describe(`POST ${ENDPOINT}`, () => {
  it('không token → 401', async () => {
    const res = await request(app).post(ENDPOINT)

    expect(res.status).toBe(401)
    expect(res.body.error).toBe('UNAUTHENTICATED')
    expect(uploadMock).not.toHaveBeenCalled()
  })

  it('token sai → 401 dù file hợp lệ', async () => {
    const res = await request(app)
      .post(ENDPOINT)
      .set('Authorization', 'Bearer token-gia')
      .attach('avatar', PNG_BYTES, { filename: 'avatar.png', contentType: 'image/png' })

    expect(res.status).toBe(401)
    expect(uploadMock).not.toHaveBeenCalled()
  })

  it('file .exe đổi đuôi .png, khai mimetype image/png → 400', async () => {
    const res = await request(app)
      .post(ENDPOINT)
      .set(AUTH_HEADER)
      .attach('avatar', EXE_BYTES, { filename: 'avatar.png', contentType: 'image/png' })

    expect(res.status).toBe(400)
    expect(res.body.error).toBe('INVALID_FILE_TYPE')
    expect(uploadMock).not.toHaveBeenCalled()
  })

  it('PNG lớn hơn 5MB → 413 LIMIT_FILE_SIZE', async () => {
    const tooLarge = Buffer.alloc(MAX_AVATAR_BYTES + 1)
    PNG_BYTES.copy(tooLarge)

    const res = await request(app)
      .post(ENDPOINT)
      .set(AUTH_HEADER)
      .attach('avatar', tooLarge, { filename: 'big.png', contentType: 'image/png' })

    expect(res.status).toBe(413)
    expect(res.body.error).toBe('LIMIT_FILE_SIZE')
    expect(uploadMock).not.toHaveBeenCalled()
  })

  it('thiếu file → 400', async () => {
    const res = await request(app).post(ENDPOINT).set(AUTH_HEADER)

    expect(res.status).toBe(400)
    expect(res.body.error).toBe('FILE_REQUIRED')
  })

  it('gửi file sai tên field → 400', async () => {
    const res = await request(app)
      .post(ENDPOINT)
      .set(AUTH_HEADER)
      .attach('photo', PNG_BYTES, { filename: 'avatar.png', contentType: 'image/png' })

    expect(res.status).toBe(400)
    expect(res.body.error).toBe('LIMIT_UNEXPECTED_FILE')
  })

  it('PNG thật → 201 và upload với type lấy từ magic bytes', async () => {
    const res = await request(app)
      .post(ENDPOINT)
      .set(AUTH_HEADER)
      .attach('avatar', PNG_BYTES, { filename: 'avatar.png', contentType: 'image/png' })

    expect(res.status).toBe(201)
    expect(res.body.mimeType).toBe('image/png')
    expect(uploadMock).toHaveBeenCalledWith(
      expect.objectContaining({ mimeType: 'image/png', publicId: TEST_USER.uid, folder: 'lab6/evidence/avatars' }),
    )
  })

  it('khai image/png nhưng nội dung là JPEG → nhận là image/jpeg (tin nội dung, không tin header)', async () => {
    const res = await request(app)
      .post(ENDPOINT)
      .set(AUTH_HEADER)
      .attach('avatar', JPEG_BYTES, { filename: 'avatar.png', contentType: 'image/png' })

    expect(res.status).toBe(201)
    expect(res.body.mimeType).toBe('image/jpeg')
  })

  it.each(['text/plain', 'image/svg+xml', 'application/pdf'])('fileFilter: khai %s → 400 dù nội dung là ảnh', async (contentType) => {
    const res = await request(app)
      .post(ENDPOINT)
      .set(AUTH_HEADER)
      .attach('avatar', JPEG_BYTES, { filename: 'avatar.jpg', contentType })

    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'INVALID_FILE_TYPE', message: 'Chỉ nhận ảnh JPEG hoặc PNG' })
    expect(uploadMock).not.toHaveBeenCalled()
  })

  it('fileFilter đồng bộ: callback được gọi trước khi hàm trả về', () => {
    const callback = vi.fn()
    const file = { mimetype: 'image/png' } as Express.Multer.File
    avatarFileFilter({} as Parameters<typeof avatarFileFilter>[0], file, callback)
    expect(callback).toHaveBeenCalledExactlyOnceWith(null, true)
  })
})
