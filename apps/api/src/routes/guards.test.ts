import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../app.js'
import { signCloudinaryParams } from '../lib/cloudinarySignature.js'
import { AUTH_HEADER } from '../test/helpers.js'
import { EVIDENCE_FOLDER, SIGNATURE_TTL_SECONDS } from './media.js'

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

  it('hợp lệ → 200 theo contract slide 30: folder evidence-feed, ttl 3600, không lộ API secret', async () => {
    const res = await request(app).post(endpoint).set(AUTH_HEADER).send({ mimeType: 'image/webp', size: 1000 })

    expect(res.status).toBe(200)
    expect(Object.keys(res.body).sort()).toEqual(['apiKey', 'cloudName', 'folder', 'signature', 'timestamp', 'ttl'])
    expect(res.body.folder).toBe('evidence-feed')
    expect(res.body.ttl).toBe(3600)
    expect(JSON.stringify(res.body)).not.toContain('test-cloudinary-secret')
  })

  it('chữ ký ký đúng { folder, timestamp } mà response trả về', async () => {
    const res = await request(app).post(endpoint).set(AUTH_HEADER).send({ mimeType: 'image/png', size: 1000 })

    const expected = signCloudinaryParams({ folder: EVIDENCE_FOLDER, timestamp: res.body.timestamp }, 'test-cloudinary-secret')
    expect(res.body.signature).toBe(expected)
    expect(Math.abs(res.body.timestamp - Date.now() / 1000)).toBeLessThan(5)
    expect(SIGNATURE_TTL_SECONDS).toBe(3600)
  })

  it('alias /sign-cloudinary (tên route trong slide) cũng có token guard', async () => {
    const noToken = await request(app).post('/api/v2/media/sign-cloudinary').send({ mimeType: 'image/png', size: 1000 })
    const ok = await request(app)
      .post('/api/v2/media/sign-cloudinary')
      .set(AUTH_HEADER)
      .send({ mimeType: 'image/png', size: 1000 })

    expect(noToken.status).toBe(401)
    expect(ok.status).toBe(200)
    expect(ok.body.folder).toBe('evidence-feed')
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

describe('GET /api/v2/posts (Zod cho query)', () => {
  it.each([
    ['limit=0', '?limit=0'],
    ['limit=1000', '?limit=1000'],
    ['limit không phải số', '?limit=abc'],
    ['before không phải ISO datetime', '?before=hom-qua'],
  ])('%s → 400 trước khi chạm DB', async (_label, query) => {
    const res = await request(app).get(`/api/v2/posts${query}`)

    expect(res.status).toBe(400)
    expect(res.body.error).toBe('VALIDATION_ERROR')
  })
})

describe('Mọi mutation không token → 401 cùng một định dạng', () => {
  it.each([
    ['POST', '/api/v2/posts'],
    ['POST', '/api/v2/media/sign'],
    ['POST', '/api/v2/media/sign-cloudinary'],
    ['POST', '/api/v2/users/me/avatar'],
  ])('%s %s', async (_method, path) => {
    const res = await request(app).post(path).send({})

    expect(res.status).toBe(401)
    expect(res.body).toEqual({ error: 'UNAUTHENTICATED', message: expect.stringContaining('Authorization') })
  })
})
