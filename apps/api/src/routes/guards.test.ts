import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../app.js'
import { AUTH_HEADER } from '../test/helpers.js'

// Các case này dừng ở auth / Zod trước khi chạm MongoDB nên không cần DB.
const app = createApp()

describe('POST /api/v2/media/sign', () => {
  const endpoint = '/api/v2/media/sign'

  it('không token → 401', async () => {
    const res = await request(app).post(endpoint).send({ mimeType: 'image/png', size: 1000 })
    expect(res.status).toBe(401)
  })

  it('MIME không cho phép → 400', async () => {
    const res = await request(app).post(endpoint).set(AUTH_HEADER).send({ mimeType: 'image/gif', size: 1000 })
    expect(res.status).toBe(400)
    expect(res.body.error).toBe('VALIDATION_ERROR')
  })

  it('size > 5MB → 400', async () => {
    const res = await request(app)
      .post(endpoint)
      .set(AUTH_HEADER)
      .send({ mimeType: 'image/png', size: 5 * 1024 * 1024 + 1 })
    expect(res.status).toBe(400)
  })

  it('hợp lệ → 200, có chữ ký nhưng không lộ API secret', async () => {
    const res = await request(app).post(endpoint).set(AUTH_HEADER).send({ mimeType: 'image/webp', size: 1000 })

    expect(res.status).toBe(200)
    expect(Object.keys(res.body).sort()).toEqual(['apiKey', 'cloudName', 'folder', 'signature', 'timestamp'])
    expect(res.body.signature).toMatch(/^[a-f0-9]{40}$/)
    expect(JSON.stringify(res.body)).not.toContain('test-cloudinary-secret')
  })
})

describe('POST /api/v2/posts', () => {
  const endpoint = '/api/v2/posts'

  it('không token → 401', async () => {
    const res = await request(app).post(endpoint).send({ caption: 'hello' })
    expect(res.status).toBe(401)
  })

  it('body rỗng → 400', async () => {
    const res = await request(app).post(endpoint).set(AUTH_HEADER).send({})
    expect(res.status).toBe(400)
  })

  it('mediaUrl không phải Cloudinary → 400', async () => {
    const res = await request(app)
      .post(endpoint)
      .set(AUTH_HEADER)
      .send({ caption: 'x', mediaUrl: 'https://evil.example.com/a.png' })
    expect(res.status).toBe(400)
  })
})
