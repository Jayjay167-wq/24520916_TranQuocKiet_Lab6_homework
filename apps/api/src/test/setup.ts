import { vi } from 'vitest'

// Không gọi Firebase thật: chỉ TEST_TOKEN là hợp lệ, mọi token khác bị từ chối như token hết hạn.
vi.mock('../lib/firebaseAdmin.js', async () => {
  const { TEST_TOKEN, TEST_USER } = await import('./helpers.js')
  return {
    adminAuth: {
      verifyIdToken: vi.fn(async (token: string) => {
        if (token !== TEST_TOKEN) throw new Error('auth/id-token-expired')
        return TEST_USER
      }),
    },
  }
})
