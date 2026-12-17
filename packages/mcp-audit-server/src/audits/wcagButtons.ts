import path from 'node:path'
import { z } from 'zod'
import { resolveExistingDir, toPosix } from '../lib/paths.js'
import { collectFiles, lineOf, readTextFile } from '../lib/walk.js'

export const WcagFindingSchema = z.object({
  rule: z.enum(['clickable-non-interactive', 'button-missing-label']),
  severity: z.enum(['high', 'medium']),
  file: z.string(),
  line: z.number().int().positive(),
  element: z.string(),
  snippet: z.string().describe('Thẻ mở, cắt tối đa 120 ký tự'),
  wcag: z.string().describe('Tiêu chí WCAG 2.2 liên quan'),
  message: z.string(),
})

export const WcagReportSchema = z.object({
  path: z.string(),
  scannedFiles: z.number().int().nonnegative(),
  findings: z.array(WcagFindingSchema),
  summary: z.object({
    clickableNonInteractive: z.number().int().nonnegative(),
    buttonMissingLabel: z.number().int().nonnegative(),
    total: z.number().int().nonnegative(),
  }),
})

export type WcagFinding = z.infer<typeof WcagFindingSchema>
export type WcagReport = z.infer<typeof WcagReportSchema>

const MARKUP_EXTENSIONS = new Set(['.tsx', '.jsx', '.html'])
const TAG_START = /<(div|span|button)(?=[\s>/])/g

type OpeningTag = { text: string; end: number; selfClosing: boolean }

/** Đọc thẻ mở JSX/HTML, bỏ qua ">" nằm trong chuỗi hoặc trong {...} (ví dụ `onClick={() => x}`). */
function readOpeningTag(source: string, start: number): OpeningTag | null {
  let depth = 0
  let quote: string | null = null
  for (let i = start + 1; i < source.length; i++) {
    const char = source[i]
    if (quote) {
      if (char === quote && source[i - 1] !== '\\') quote = null
      continue
    }
    if (char === '"' || char === "'" || char === '`') quote = char
    else if (char === '{') depth++
    else if (char === '}') depth = Math.max(0, depth - 1)
    else if (char === '>' && depth === 0) {
      const text = source.slice(start, i + 1)
      return { text, end: i + 1, selfClosing: source[i - 1] === '/' }
    }
  }
  return null
}

const NON_EMPTY_ATTR = (name: string) => new RegExp(`\\b${name}\\s*=\\s*(?:"[^"]*\\S[^"]*"|'[^']*\\S[^']*'|\\{)`)
const HAS_LABEL_ATTR = [NON_EMPTY_ATTR('aria-label'), NON_EMPTY_ATTR('aria-labelledby'), NON_EMPTY_ATTR('title')]
const HAS_ON_CLICK = /\bon[Cc]lick\s*=/
const ARIA_HIDDEN_ELEMENT = /<(\w+)\b[^>]*\baria-hidden\s*=\s*(?:"true"|'true'|\{true\})[^>]*>[\s\S]*?<\/\1>/g

/** Ước lượng nội dung đọc được của <button>: bỏ phần aria-hidden, icon, comment, khoảng trắng JSX. */
function hasReadableContent(inner: string): boolean {
  const visible = inner
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(ARIA_HIDDEN_ELEMENT, '')
    .replace(/<svg\b[\s\S]*?<\/svg>/g, '')
    .replace(/<[^>]+\/>/g, '')
    .replace(/<\/?[^>]+>/g, '')
    .replace(/\{\s*(['"`])\s*\1\s*\}/g, '')
  // Còn {biểu thức} → có thể là text động, không kết luận thiếu nhãn để tránh báo nhầm.
  return visible.includes('{') || visible.trim() !== ''
}

function snippetOf(tag: string): string {
  const flat = tag.replace(/\s+/g, ' ')
  return flat.length > 120 ? `${flat.slice(0, 117)}...` : flat
}

function auditSource(relativePath: string, source: string): WcagFinding[] {
  const findings: WcagFinding[] = []

  for (const match of source.matchAll(TAG_START)) {
    const element = match[1] ?? ''
    const tag = readOpeningTag(source, match.index)
    if (!tag) continue
    const line = lineOf(source, match.index)

    if (element === 'div' || element === 'span') {
      if (!HAS_ON_CLICK.test(tag.text)) continue
      findings.push({
        rule: 'clickable-non-interactive',
        severity: 'high',
        file: relativePath,
        line,
        element,
        snippet: snippetOf(tag.text),
        wcag: '2.1.1 Keyboard, 4.1.2 Name, Role, Value',
        message: `<${element}> có onClick nhưng không focus được bằng bàn phím và không có role. Đổi thành <button type="button">.`,
      })
      continue
    }

    // element === 'button'
    if (HAS_LABEL_ATTR.some((attr) => attr.test(tag.text))) continue
    let labelled = false
    if (!tag.selfClosing) {
      const close = source.indexOf('</button>', tag.end)
      labelled = close !== -1 && hasReadableContent(source.slice(tag.end, close))
    }
    if (!labelled) {
      findings.push({
        rule: 'button-missing-label',
        severity: 'high',
        file: relativePath,
        line,
        element,
        snippet: snippetOf(tag.text),
        wcag: '4.1.2 Name, Role, Value, 2.5.3 Label in Name',
        message: '<button> không có tên truy cập được (chỉ có icon / nội dung aria-hidden). Thêm text hoặc aria-label.',
      })
    }
  }

  return findings
}

export async function scanWcagButtons(root: string, target = '.', ignore: readonly string[] = []): Promise<WcagReport> {
  const baseDir = await resolveExistingDir(root, target)
  const files = await collectFiles(baseDir, {
    ignore,
    include: (relativePath) => MARKUP_EXTENSIONS.has(path.posix.extname(relativePath)),
  })

  const findings: WcagFinding[] = []
  for (const file of files) {
    const source = await readTextFile(file)
    if (source !== null) findings.push(...auditSource(file.relativePath, source))
  }

  const clickableNonInteractive = findings.filter((finding) => finding.rule === 'clickable-non-interactive').length
  return {
    path: toPosix(path.relative(root, baseDir)) || '.',
    scannedFiles: files.length,
    findings,
    summary: {
      clickableNonInteractive,
      buttonMissingLabel: findings.length - clickableNonInteractive,
      total: findings.length,
    },
  }
}
