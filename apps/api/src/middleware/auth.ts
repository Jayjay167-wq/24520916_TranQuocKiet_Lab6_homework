import type { Request, RequestHandler } from 'express'
import type { DecodedIdToken } from 'firebase-admin/auth'
import { adminAuth } from '../lib/firebaseAdmin.js'
import { HttpError } from '../lib/httpError.js'

export type AuthUser = {
  uid: string
  username: string
  email?: string
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser
    }
  }
}

/** Username lấy từ token (displayName → phần trước @ của email), không tin body client. */
function toUsername(token: DecodedIdToken): string {
  const name: unknown = token.name
  const raw = typeof name === 'string' && name.trim() !== '' ? name : (token.email?.split('@')[0] ?? '')
  const cleaned = raw.replace(/[^a-zA-Z0-9_.]/g, '').slice(0, 30)
  return cleaned !== '' ? cleaned : `user_${token.uid.slice(0, 8)}`
}

// Ném HttpError thay vì tự res.status(401): Express 5 chuyển lỗi của middleware async tới errorHandler,
// nên mọi 401 có chung một định dạng JSON.
export const verifyFirebaseToken: RequestHandler = async (req, _res, next) => {
  const token = /^Bearer\s+(\S+)$/i.exec(req.get('authorization') ?? '')?.[1]
  if (!token) {
    throw new HttpError(401, 'UNAUTHENTICATED', 'Thiếu header Authorization: Bearer <Firebase ID token>')
  }

  // Token sai / hết hạn / bị thu hồi đều là 401, không để rơi xuống 500.
  const decoded = await adminAuth.verifyIdToken(token, true).catch(() => null)
  if (!decoded) {
    throw new HttpError(401, 'UNAUTHENTICATED', 'Firebase ID token không hợp lệ hoặc đã hết hạn')
  }

  req.authUser = {
    uid: decoded.uid,
    username: toUsername(decoded),
    ...(decoded.email ? { email: decoded.email } : {}),
  }
  next()
}

/** Dùng trong handler đứng sau verifyFirebaseToken. */
export function requireAuthUser(req: Request): AuthUser {
  if (!req.authUser) throw new HttpError(401, 'UNAUTHENTICATED', 'Chưa xác thực')
  return req.authUser
}
