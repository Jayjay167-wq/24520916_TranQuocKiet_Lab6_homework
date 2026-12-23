import cors from 'cors'
import express, { type Router } from 'express'
import { env } from './config/env.js'
import { errorHandler, notFound } from './middleware/errorHandler.js'
import { avatarRouter } from './routes/avatar.js'
import { mediaRouter } from './routes/media.js'
import { postsRouter } from './routes/posts.js'

/** Mọi router của API khai ở đây; routes/mutations-auth.test.ts duyệt bảng này để kiểm token guard. */
export const API_ROUTERS: ReadonlyArray<readonly [path: string, router: Router]> = [
  ['/api/v2/posts', postsRouter],
  ['/api/v2/media', mediaRouter],
  ['/api/v2/users/me/avatar', avatarRouter],
]

export function createApp() {
  const app = express()

  app.disable('x-powered-by')
  app.use(cors({ origin: env.CORS_ORIGIN }))
  app.use(express.json({ limit: '100kb' }))

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true })
  })
  for (const [path, router] of API_ROUTERS) app.use(path, router)

  app.use(notFound)
  app.use(errorHandler)
  return app
}
