import express from 'express'
import mongoose from 'mongoose'
import multer from 'multer'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { HttpError } from '../lib/httpError.js'
import { errorHandler, notFound, toErrorResponse } from './errorHandler.js'

// App nhỏ chỉ để ném từng loại lỗi qua errorHandler thật, giống cách route thật làm.
function buildApp() {
  const app = express()
  app.use(express.json({ limit: '100kb' }))
  app.get('/zod', () => {
    z.object({ limit: z.number() }).parse({ limit: 'x' })
  })
  app.get('/http-401', async () => {
    throw new HttpError(401, 'UNAUTHENTICATED', 'Chưa xác thực')
  })
  app.get('/async-boom', async () => {
    await Promise.resolve()
    throw new Error('lỗi bất ngờ trong handler async')
  })
  app.get('/rejected-promise', () => Promise.reject(new Error('promise bị reject')))
  app.post('/json', (req, res) => {
    res.json({ received: req.body })
  })
  app.use(notFound)
  app.use(errorHandler)
  return app
}

const app = buildApp()
const unhandled = vi.fn()
const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

beforeAll(() => {
  process.on('unhandledRejection', unhandled)
})
beforeEach(() => {
  unhandled.mockClear()
  consoleError.mockClear()
})
afterAll(() => {
  process.off('unhandledRejection', unhandled)
  consoleError.mockRestore()
})

describe('errorHandler (Express 5)', () => {
  it('ZodError → 400 VALIDATION_ERROR kèm issues', async () => {
    const res = await request(app).get('/zod')

    expect(res.status).toBe(400)
    expect(res.body.error).toBe('VALIDATION_ERROR')
    expect(res.body.issues).toEqual([expect.objectContaining({ path: 'limit' })])
  })

  it('HttpError 401 → 401 giữ nguyên code', async () => {
    const res = await request(app).get('/http-401')
    expect(res.status).toBe(401)
    expect(res.body).toEqual({ error: 'UNAUTHENTICATED', message: 'Chưa xác thực' })
  })

  it.each(['/async-boom', '/rejected-promise'])('%s → 500 JSON, không unhandled rejection, không lộ message gốc', async (path) => {
    const res = await request(app).get(path)
    await new Promise((resolve) => setImmediate(resolve))

    expect(res.status).toBe(500)
    expect(res.body).toEqual({ error: 'INTERNAL_ERROR', message: 'Lỗi máy chủ' })
    expect(unhandled).not.toHaveBeenCalled()
    expect(consoleError).toHaveBeenCalledTimes(1)
  })

  it('body JSON > 100kb → 413 PAYLOAD_TOO_LARGE', async () => {
    const res = await request(app)
      .post('/json')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ blob: 'x'.repeat(110 * 1024) }))

    expect(res.status).toBe(413)
    expect(res.body.error).toBe('PAYLOAD_TOO_LARGE')
  })

  it('JSON hỏng → 400 BAD_REQUEST', async () => {
    const res = await request(app).post('/json').set('Content-Type', 'application/json').send('{"caption": ')
    expect(res.status).toBe(400)
    expect(res.body.error).toBe('BAD_REQUEST')
  })

  it('route không tồn tại → 404 JSON', async () => {
    const res = await request(app).get('/khong-co')
    expect(res.status).toBe(404)
    expect(res.body.error).toBe('NOT_FOUND')
  })

  it('lỗi 4xx không bị log, chỉ 5xx mới log', async () => {
    await request(app).get('/zod')
    expect(consoleError).not.toHaveBeenCalled()
  })
})

describe('toErrorResponse', () => {
  it('multer LIMIT_FILE_SIZE → 413, lỗi multer khác → 400', () => {
    expect(toErrorResponse(new multer.MulterError('LIMIT_FILE_SIZE')).status).toBe(413)
    expect(toErrorResponse(new multer.MulterError('LIMIT_UNEXPECTED_FILE')).status).toBe(400)
  })

  it('Mongoose CastError → 400 thay vì 500', () => {
    const castError = new mongoose.Error.CastError('ObjectId', 'abc', '_id')
    expect(toErrorResponse(castError).status).toBe(400)
  })

  it('lỗi lạ (kể cả không phải Error) → 500', () => {
    expect(toErrorResponse(new Error('x')).status).toBe(500)
    expect(toErrorResponse('chuỗi bị throw').status).toBe(500)
  })
})
