import { describe, expect, it } from 'vitest'
import { parseServerEnv } from './env.js'

// Env hợp lệ tối thiểu (giá trị giả, giống vitest.config.ts).
const VALID = {
  MONGODB_URI: 'mongodb://127.0.0.1:27017/lab6-test',
  FIREBASE_PROJECT_ID: 'test-project',
  FIREBASE_CLIENT_EMAIL: 'test@test-project.iam.gserviceaccount.com',
  FIREBASE_PRIVATE_KEY: 'test-private-key',
  PUSHER_APP_ID: 'test-app',
  PUSHER_KEY: 'test-key',
  PUSHER_SECRET: 'test-pusher-secret',
  PUSHER_CLUSTER: 'ap1',
  CLOUDINARY_CLOUD_NAME: 'test-cloud',
  CLOUDINARY_API_KEY: 'test-cloudinary-key',
  CLOUDINARY_API_SECRET: 'test-cloudinary-secret',
}

describe('parseServerEnv', () => {
  it('env đúng tên → parse được, có default PORT và CORS_ORIGIN', () => {
    const env = parseServerEnv(VALID)
    expect(env.PORT).toBe(4000)
    expect(env.CORS_ORIGIN).toBe('http://localhost:5173')
  })

  it('đặt CLIENT_ORIGIN (tên cũ) → báo lỗi chỉ ra tên đúng thay vì im lặng dùng default', () => {
    expect(() => parseServerEnv({ ...VALID, CLIENT_ORIGIN: 'http://localhost:5174' })).toThrow(
      'CLIENT_ORIGIN: tên cũ, code không đọc biến này → đổi thành CORS_ORIGIN',
    )
  })

  it('dùng file service account thay cho 3 biến Firebase Admin → báo đúng tên cần đặt', () => {
    const withoutAdminVars = Object.fromEntries(Object.entries(VALID).filter(([key]) => !key.startsWith('FIREBASE_')))
    expect(() => parseServerEnv({ ...withoutAdminVars, GOOGLE_APPLICATION_CREDENTIALS: './serviceAccount.json' })).toThrow(
      'FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY',
    )
  })

  it('thông báo lỗi nêu tên biến nhưng không chứa giá trị secret', () => {
    let message = ''
    try {
      parseServerEnv({ ...VALID, CLIENT_ORIGIN: 'x', CLOUDINARY_API_SECRET: '' })
    } catch (error) {
      message = error instanceof Error ? error.message : String(error)
    }
    expect(message).toContain('CLOUDINARY_API_SECRET')
    expect(message).not.toContain('test-pusher-secret')
  })
})
