import type { ErrorRequestHandler, RequestHandler } from 'express'
import mongoose from 'mongoose'
import multer from 'multer'
import { ZodError } from 'zod'
import { HttpError } from '../lib/httpError.js'

export const notFound: RequestHandler = (req, res) => {
  res.status(404).json({ error: 'NOT_FOUND', message: `Không có route ${req.method} ${req.path}` })
}

/** body-parser gắn `status` + `type` cho lỗi JSON hỏng (entity.parse.failed) / body quá lớn (entity.too.large). */
function isBodyParserError(err: unknown): err is { status: number; type: string; message: string } {
  return typeof err === 'object' && err !== null && 'type' in err && 'status' in err && typeof err.status === 'number'
}

const MULTER_MESSAGES: Partial<Record<multer.ErrorCode, string>> = {
  LIMIT_FILE_SIZE: 'File vượt quá 5MB',
  LIMIT_FILE_COUNT: 'Chỉ được gửi 1 file',
  LIMIT_UNEXPECTED_FILE: 'File phải gửi ở field "avatar"',
  LIMIT_FIELD_COUNT: 'Không nhận thêm field ngoài file',
}

export type ApiErrorBody = {
  error: string
  message: string
  issues?: Array<{ path: string; message: string }>
}

/** Quy mọi lỗi về (status, body). Hàm thuần để test được từng nhánh. */
export function toErrorResponse(err: unknown): { status: number; body: ApiErrorBody } {
  if (err instanceof ZodError) {
    return {
      status: 400,
      body: {
        error: 'VALIDATION_ERROR',
        message: 'Dữ liệu gửi lên không hợp lệ',
        issues: err.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      },
    }
  }

  if (err instanceof HttpError) {
    return { status: err.status, body: { error: err.code, message: err.message } }
  }

  if (err instanceof multer.MulterError) {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400
    return { status, body: { error: err.code, message: MULTER_MESSAGES[err.code] ?? err.message } }
  }

  if (isBodyParserError(err) && err.status < 500) {
    const tooLarge = err.status === 413
    return {
      status: err.status,
      body: tooLarge
        ? { error: 'PAYLOAD_TOO_LARGE', message: 'Body JSON vượt quá 100kb' }
        : { error: 'BAD_REQUEST', message: 'Body không phải JSON hợp lệ' },
    }
  }

  if (err instanceof mongoose.Error.CastError || err instanceof mongoose.Error.ValidationError) {
    return { status: 400, body: { error: 'VALIDATION_ERROR', message: err.message } }
  }

  return { status: 500, body: { error: 'INTERNAL_ERROR', message: 'Lỗi máy chủ' } }
}

/**
 * Express 5: promise bị reject trong handler/middleware async tự tới đây → route không cần try/catch,
 * không có unhandled rejection. 400 Zod · 401 token · 413 file/body quá lớn · 500 còn lại.
 */
export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  // Đã gửi một phần response thì chỉ Express mới đóng kết nối an toàn được.
  if (res.headersSent) {
    next(err)
    return
  }

  const { status, body } = toErrorResponse(err)
  // Chỉ log lỗi máy chủ; lỗi 4xx là lỗi của client, log ra chỉ thêm nhiễu.
  if (status >= 500) console.error(`[api] ${req.method} ${req.originalUrl} lỗi không xử lý được:`, err)
  res.status(status).json(body)
}
