import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ObjectIdSchema } from '../types/post.ts'
import { createPost, requestUploadSignature } from './api.ts'
import { UploadAbortedError, uploadToCloudinary } from './cloudinaryUpload.ts'
import { createOptimisticPost, publishEvidence } from './publishEvidence.ts'

vi.mock('./api.ts', () => ({ createPost: vi.fn(), requestUploadSignature: vi.fn() }))
vi.mock('./cloudinaryUpload.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./cloudinaryUpload.ts')>()),
  uploadToCloudinary: vi.fn(),
}))

const SECURE_URL = 'https://res.cloudinary.com/demo/image/upload/evidence-feed/a.png'
const saved = {
  _id: '6759b2000000000000000099',
  authorUid: 'u1',
  username: 'kiet',
  caption: 'x',
  likeCount: 0,
  verified: false,
  createdAt: '2026-12-23T10:00:00.000Z',
}
const newFile = () => new File(['x'], 'a.png', { type: 'image/png' })

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(requestUploadSignature).mockResolvedValue({
    timestamp: 1,
    signature: 'a'.repeat(40),
    folder: 'evidence-feed',
    apiKey: 'k',
    cloudName: 'demo',
  })
  vi.mocked(uploadToCloudinary).mockResolvedValue({ secureUrl: SECURE_URL, publicId: 'a' })
  vi.mocked(createPost).mockResolvedValue(saved)
})

describe('publishEvidence', () => {
  it('ký → upload → tạo bài với secure_url', async () => {
    await expect(publishEvidence({ caption: 'x', file: newFile() })).resolves.toEqual(saved)
    expect(createPost).toHaveBeenCalledWith({ caption: 'x', mediaUrl: SECURE_URL })
  })

  it('chỉ có caption → không xin chữ ký, không upload', async () => {
    await publishEvidence({ caption: 'x' })
    expect(requestUploadSignature).not.toHaveBeenCalled()
    expect(createPost).toHaveBeenCalledWith({ caption: 'x' })
  })

  it('upload lỗi → ném lỗi, không tạo bài', async () => {
    vi.mocked(uploadToCloudinary).mockRejectedValue(new Error('Lỗi mạng'))
    await expect(publishEvidence({ caption: 'x', file: newFile() })).rejects.toThrow('Lỗi mạng')
    expect(createPost).not.toHaveBeenCalled()
  })

  it('tạo bài lỗi rồi đăng lại cùng file → dùng ảnh đã lên, không upload lần 2', async () => {
    const file = newFile()
    vi.mocked(createPost).mockRejectedValueOnce(new Error('500'))
    await expect(publishEvidence({ caption: 'x', file })).rejects.toThrow('500')
    await publishEvidence({ caption: 'x', file })

    expect(uploadToCloudinary).toHaveBeenCalledTimes(1)
    expect(createPost).toHaveBeenLastCalledWith({ caption: 'x', mediaUrl: SECURE_URL })
  })

  it('hủy đúng lúc ảnh vừa lên xong → UploadAbortedError, không tạo bài', async () => {
    const controller = new AbortController()
    vi.mocked(uploadToCloudinary).mockImplementation(async () => {
      controller.abort()
      return { secureUrl: SECURE_URL, publicId: 'a' }
    })
    await expect(publishEvidence({ caption: 'x', file: newFile(), signal: controller.signal })).rejects.toBeInstanceOf(
      UploadAbortedError,
    )
    expect(createPost).not.toHaveBeenCalled()
  })
})

describe('createOptimisticPost', () => {
  const author = { uid: 'uid-12345678', displayName: 'Trần Kiệt 99', email: 'kiet@uit.edu.vn' }

  it('id tạm không phải ObjectId và không trùng nhau', () => {
    const [a, b] = [createOptimisticPost(author, { caption: 'x' }), createOptimisticPost(author, { caption: 'x' })]
    expect(ObjectIdSchema.safeParse(a._id).success).toBe(false)
    expect(a._id).not.toBe(b._id)
    expect(a.pending).toBe(true)
  })

  it('username cùng quy tắc với server: bỏ ký tự lạ → phần trước @ → user_<uid>', () => {
    expect(createOptimisticPost(author, { caption: '' }).username).toBe('TrnKit99')
    expect(createOptimisticPost({ ...author, displayName: null }, { caption: '' }).username).toBe('kiet')
    expect(createOptimisticPost({ uid: 'abcdefghij', displayName: null, email: null }, { caption: '' }).username).toBe(
      'user_abcdefgh',
    )
  })
})
