import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { z } from 'zod'
import { resolveInsideRoot, toPosix } from '../src/lib/paths.js'

export const ApplyPatchInputSchema = z.object({
  file: z.string().min(1).describe('File cần sửa, tương đối so với root'),
  find: z.string().min(1).describe('Đoạn code cũ, phải xuất hiện ĐÚNG 1 lần trong file'),
  replace: z.string().describe('Đoạn code mới'),
  reason: z.string().min(5).describe('Lý do sửa, hiển thị cho người duyệt'),
})

export type ApplyPatchInput = z.infer<typeof ApplyPatchInputSchema>
export type ApplyPatchResult = { applied: boolean; file: string; message: string }

const BLOCKED_SEGMENTS = new Set(['.git', 'node_modules'])
const ENV_FILE = /^\.env(?:\..+)?$/

function countOccurrences(text: string, needle: string): number {
  let count = 0
  for (let index = text.indexOf(needle); index !== -1; index = text.indexOf(needle, index + needle.length)) count++
  return count
}

/**
 * Thực thi patch đã được người dùng duyệt. Không throw: trả lý do từ chối để model đọc được.
 * Chặn đường dẫn ngoài root, file .env, .git, node_modules.
 */
export async function applyPatchToFile(root: string, input: ApplyPatchInput): Promise<ApplyPatchResult> {
  let absolute: string
  try {
    absolute = resolveInsideRoot(root, input.file)
  } catch (error) {
    return { applied: false, file: input.file, message: error instanceof Error ? error.message : String(error) }
  }

  const relative = toPosix(path.relative(root, absolute))
  const segments = relative.split('/')
  if (segments.some((segment) => BLOCKED_SEGMENTS.has(segment)) || ENV_FILE.test(path.basename(absolute))) {
    return { applied: false, file: relative, message: 'Không được sửa file .env, .git hoặc node_modules' }
  }

  const original = await readFile(absolute, 'utf8').catch(() => null)
  if (original === null) return { applied: false, file: relative, message: 'Không đọc được file' }

  const occurrences = countOccurrences(original, input.find)
  if (occurrences !== 1) {
    return {
      applied: false,
      file: relative,
      message: `Đoạn "find" xuất hiện ${occurrences} lần (cần đúng 1) — thêm ngữ cảnh cho đoạn find`,
    }
  }

  await writeFile(absolute, original.replace(input.find, () => input.replace), 'utf8')
  return { applied: true, file: relative, message: 'Đã áp dụng patch' }
}
