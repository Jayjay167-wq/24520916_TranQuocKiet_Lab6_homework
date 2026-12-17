import { readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { toPosix } from './paths.js'

export const DEFAULT_IGNORED_DIRS: ReadonlySet<string> = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  'coverage',
  'playwright-report',
  'test-results',
  '.vite',
  '.patches',
  'Claude outputs',
])

const MAX_FILE_BYTES = 512 * 1024

export type SourceFile = {
  /** Đường dẫn tương đối so với thư mục quét, dạng posix. */
  relativePath: string
  absolutePath: string
}

type WalkOptions = {
  /** Đường dẫn con (posix, tương đối thư mục quét) cần bỏ qua, ví dụ "packages/mcp-audit-server/fixtures". */
  ignore?: readonly string[]
  include: (relativePath: string) => boolean
}

export async function collectFiles(baseDir: string, { ignore = [], include }: WalkOptions): Promise<SourceFile[]> {
  const ignored = ignore.map((entry) => entry.replace(/^\.?\/+|\/+$/g, ''))
  const files: SourceFile[] = []

  async function visit(dir: string): Promise<void> {
    const entries = await readdir(dir, { withFileTypes: true })
    for (const entry of entries) {
      const absolutePath = path.join(dir, entry.name)
      const relativePath = toPosix(path.relative(baseDir, absolutePath))
      if (ignored.some((prefix) => relativePath === prefix || relativePath.startsWith(`${prefix}/`))) continue

      if (entry.isDirectory()) {
        if (!DEFAULT_IGNORED_DIRS.has(entry.name)) await visit(absolutePath)
      } else if (entry.isFile() && include(relativePath)) {
        files.push({ relativePath, absolutePath })
      }
    }
  }

  await visit(baseDir)
  return files.sort((a, b) => a.relativePath.localeCompare(b.relativePath))
}

/** Đọc file text; bỏ qua file quá lớn (bundle, ảnh lỡ đặt đuôi .js...). */
export async function readTextFile(file: SourceFile): Promise<string | null> {
  const info = await stat(file.absolutePath)
  if (info.size > MAX_FILE_BYTES) return null
  return readFile(file.absolutePath, 'utf8')
}

export function lineOf(text: string, index: number): number {
  let line = 1
  for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) line++
  return line
}
