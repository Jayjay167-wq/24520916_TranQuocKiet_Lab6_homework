import type { Router } from 'express'
import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { API_ROUTERS, createApp } from '../app.js'
import { uploadImageBuffer } from '../lib/cloudinaryUpload.js'
import { Post } from '../models/Post.js'

vi.mock('../lib/cloudinaryUpload.js', () => ({ uploadImageBuffer: vi.fn() }))

type Method = 'post' | 'put' | 'patch' | 'delete'
const SAFE_METHODS = new Set(['get', 'head', 'options'])
const app = createApp()

/** Các route ghi dữ liệu mà một router thật sự đăng ký, ví dụ ['post', '/sign']. */
function mutationsOf(router: Router): Array<[Method, string]> {
  return router.stack.flatMap(({ route }) =>
    route
      ? [...new Set(route.stack.map((layer) => layer.method))]
          .filter((method) => !SAFE_METHODS.has(method))
          .map((method): [Method, string] => [method as Method, route.path])
      : [],
  )
}

// Lấy từ router chứ không liệt kê tay: thêm route mutation mới mà quên verifyFirebaseToken là test đỏ.
const mutations = API_ROUTERS.flatMap(([base, router]) =>
  mutationsOf(router).map(([method, path]): [Method, string] => [method, path === '/' ? base : base + path]),
)

const createSpy = vi.spyOn(Post, 'create')
beforeEach(() => {
  createSpy.mockClear()
  vi.mocked(uploadImageBuffer).mockClear()
})

describe('Mọi route mutation đều cần Firebase token', () => {
  it('dò ra đủ các mutation hiện có', () => {
    expect(mutations).toEqual(
      expect.arrayContaining([
        ['post', '/api/v2/posts'],
        ['post', '/api/v2/media/sign'],
        ['post', '/api/v2/media/sign-cloudinary'],
        ['post', '/api/v2/users/me/avatar'],
      ]),
    )
  })

  it('không có mutation nào nằm ngoài API_ROUTERS', () => {
    const known = new Set<unknown>(API_ROUTERS.map(([, router]) => router))
    const strayRouters = app.router.stack.filter(({ handle }) => 'stack' in handle && !known.has(handle))

    expect(mutationsOf(app.router)).toEqual([])
    expect(strayRouters).toEqual([])
  })

  describe.each(mutations)('%s %s', (method, path) => {
    it.each([
      ['không có header', undefined],
      ['Bearer rỗng', 'Bearer '],
      ['sai kiểu xác thực', 'Basic dXNlcjpwYXNz'],
      ['token không hợp lệ', 'Bearer token-gia'],
    ])('%s → 401, không ghi gì', async (_label, authorization) => {
      const call = request(app)[method](path)
      if (authorization) call.set('Authorization', authorization)
      const res = await call.send({ caption: 'x', mimeType: 'image/png', size: 1000 })

      expect(res.status).toBe(401)
      expect(res.body).toEqual({ error: 'UNAUTHENTICATED', message: expect.any(String) })
      expect(createSpy).not.toHaveBeenCalled()
      expect(uploadImageBuffer).not.toHaveBeenCalled()
    })
  })
})
