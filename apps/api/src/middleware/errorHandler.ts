import type { ErrorRequestHandler, RequestHandler } from 'express'
import multer from 'multer'
import { ZodError } from 'zod'
import { HttpError } from '../lib/httpError.js'

export const notFound: RequestHandler = (req, res) => {
  res.status(404).json({ error: 'NOT_FOUND', message: `Không có route ${req.method} ${req.path}` })
}

/** body-parser gắn `status` + `type` cho lỗi JSON hỏng / body quá lớn. */
function isBodyParserError(err: unknown): err is { status: number; type: string; message: string } {
  return typeof err === 'object' && err !== null && 'type' in err && 'status' in err && typeof err.status === 'number'
}

const MULTER_MESSAGES: Partial<Record<multer.ErrorCode, string>> = {
  LIMIT_FILE_SIZE: 'File vượt quá 5MB',
  LIMIT_FILE_COUNT: 'Chỉ được gửi 1 file',
  LIMIT_UNEXPECTED_FILE: 'File phải gửi ở field "avatar"',
  LIMIT_FIELD_COUNT: 'Không nhận thêm field ngoài file',
}

// Express 5 tự chuyển promise bị reject trong handler async tới đây → route không cần try/catch.
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      issues: err.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    })
    return
  }

  if (err instanceof multer.MulterError) {
    res.status(400).json({ error: err.code, message: MULTER_MESSAGES[err.code] ?? err.message })
    return
  }

  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.code, message: err.message })
    return
  }

  if (isBodyParserError(err) && err.status < 500) {
    res.status(err.status).json({ error: 'BAD_REQUEST', message: err.message })
    return
  }

  console.error('[api] lỗi không xử lý được:', err)
  res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Lỗi máy chủ' })
}
