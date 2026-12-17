import { stat } from 'node:fs/promises'
import path from 'node:path'

/** Lỗi do input của tool (đường dẫn sai, ngoài root...) → trả về isError: true, không làm sập server. */
export class AuditInputError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AuditInputError'
  }
}

/**
 * Thư mục gốc mà tool được phép đọc: MCP_AUDIT_ROOT → INIT_CWD (thư mục gõ lệnh npm,
 * vì `npm run -w <pkg>` đổi cwd sang thư mục package) → cwd.
 */
export function getAuditRoot(env: NodeJS.ProcessEnv = process.env): string {
  return path.resolve(env.MCP_AUDIT_ROOT ?? env.INIT_CWD ?? process.cwd())
}

export function toPosix(relativePath: string): string {
  return relativePath.split(path.sep).join('/')
}

/** Resolve `target` bên trong `root`; chặn `..` và đường dẫn tuyệt đối ra ngoài root. */
export function resolveInsideRoot(root: string, target: string): string {
  const absolute = path.resolve(root, target)
  const relative = path.relative(root, absolute)
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new AuditInputError(`Đường dẫn "${target}" nằm ngoài thư mục được phép audit`)
  }
  return absolute
}

export async function resolveExistingDir(root: string, target: string): Promise<string> {
  const absolute = resolveInsideRoot(root, target)
  const info = await stat(absolute).catch(() => null)
  if (!info) throw new AuditInputError(`Không tìm thấy "${target}"`)
  if (!info.isDirectory()) throw new AuditInputError(`"${target}" không phải thư mục`)
  return absolute
}
