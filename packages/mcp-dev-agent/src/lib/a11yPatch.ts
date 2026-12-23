import { formatPatch, structuredPatch } from 'diff'
import { readFile, realpath, writeFile } from 'node:fs/promises'
import path from 'node:path'
import ts from 'typescript'
import { z } from 'zod'
import { AuditInputError, resolveExistingDir, resolveInsideRoot, toPosix } from '../../../mcp-audit-server/src/lib/paths.js'
import { collectFiles } from '../../../mcp-audit-server/src/lib/walk.js'
import { WcagViolationSchema } from '../tools/auditWcagRoute.js'
import { findA11yIssues, matchScore, type A11yIssue, type Edit } from './a11yIssues.js'

export const A11yPatchInputSchema = z.object({
  file: z
    .string()
    .min(1)
    .optional()
    .describe('File .tsx/.jsx cần sửa, tương đối so với root. Không kèm violations thì sửa mọi lỗi a11y tìm thấy trong file.'),
  violations: z
    .array(
      WcagViolationSchema.pick({ rule: true, snippet: true }).extend({
        label: z.string().trim().min(1).max(120).optional().describe('Nhãn nên dùng, cùng ngôn ngữ với giao diện'),
      }),
    )
    .min(1)
    .optional()
    .describe('Vi phạm lấy nguyên từ audit_wcag_route; tool tự tìm phần tử tương ứng trong source.'),
  path: z.string().default('.').describe('Thư mục tìm source khi chỉ có violations, ví dụ apps/web/src'),
})
export type A11yPatchInput = z.input<typeof A11yPatchInputSchema>

const FixSchema = z.object({ file: z.string(), line: z.number().int().positive(), rule: z.string(), description: z.string() })
const UnresolvedSchema = z.object({
  rule: z.string(),
  location: z.string().nullable().describe('file:dòng, null khi không tìm thấy trong source'),
  snippet: z.string(),
  reason: z.string(),
})

export const A11yPatchOutputSchema = z.object({
  applied: z.boolean().describe('true chỉ khi người dùng đã duyệt và file đã được ghi'),
  message: z.string(),
  diff: z.string().describe('Unified diff, rỗng khi không có gì để sửa'),
  fixes: z.array(FixSchema),
  unresolved: z.array(UnresolvedSchema).describe('Lỗi không tự sửa được, kèm lý do'),
})
export type A11yPatchOutput = z.infer<typeof A11yPatchOutputSchema>

type FileChange = { relativePath: string; absolutePath: string; before: string; after: string }
export type A11yPatchPlan = Pick<A11yPatchOutput, 'diff' | 'fixes' | 'unresolved'> & { changes: FileChange[] }

const SOURCE_FILE = /\.[jt]sx$/
const TEST_FILE = /\.(?:test|spec)\.[jt]sx$/
const BLOCKED_SEGMENTS = new Set(['.git', 'node_modules', 'dist'])

type SourceFile = { relativePath: string; absolutePath: string; source: string; issues: A11yIssue[] }

function syntaxErrorCount(fileName: string, source: string): number {
  const { diagnostics } = ts.transpileModule(source, {
    fileName,
    reportDiagnostics: true,
    compilerOptions: { jsx: ts.JsxEmit.Preserve, target: ts.ScriptTarget.Latest },
  })
  return diagnostics?.length ?? 0
}

async function loadSource(root: string, absolutePath: string): Promise<SourceFile> {
  const relativePath = toPosix(path.relative(root, absolutePath))
  const source = await readFile(absolutePath, 'utf8').catch(() => {
    throw new AuditInputError(`Không đọc được file "${relativePath}"`)
  })
  return { relativePath, absolutePath, source, issues: findA11yIssues(relativePath, source) }
}

/** Chỉ cho sửa source JSX/TSX trong root, kể cả khi đường dẫn đi qua symlink. */
async function resolveEditableFile(root: string, file: string): Promise<string> {
  const absolutePath = resolveInsideRoot(root, file)
  if (!SOURCE_FILE.test(absolutePath)) throw new AuditInputError(`Chỉ sửa được file .tsx/.jsx, không phải "${file}"`)
  if (toPosix(path.relative(root, absolutePath)).split('/').some((segment) => BLOCKED_SEGMENTS.has(segment))) {
    throw new AuditInputError(`Không được sửa file trong ${[...BLOCKED_SEGMENTS].join(', ')}`)
  }
  const real = await realpath(absolutePath).catch(() => {
    throw new AuditInputError(`Không tìm thấy "${file}"`)
  })
  resolveInsideRoot(await realpath(root), real)
  return absolutePath
}

function applyEdits(source: string, edits: readonly Edit[]): string {
  // Từ cuối lên đầu để vị trí của các chỗ sửa phía trước không bị lệch.
  return [...edits]
    .sort((a, b) => b.start - a.start || b.end - a.end)
    .reduce((text, { start, end, text: replacement }) => text.slice(0, start) + replacement + text.slice(end), source)
}

function toUnifiedDiff({ relativePath, before, after }: FileChange): string {
  return formatPatch(structuredPatch(`a/${relativePath}`, `b/${relativePath}`, before, after, undefined, undefined, { context: 3 })).replace(
    /^=+\r?\n/,
    '',
  )
}

/** Tính patch, KHÔNG ghi gì. Ghi file là việc của applyA11yPatch, chỉ gọi sau khi người dùng duyệt. */
export async function planA11yPatch(root: string, input: A11yPatchInput): Promise<A11yPatchPlan> {
  const { file, violations, path: searchPath } = A11yPatchInputSchema.parse(input)
  if (!file && !violations) throw new AuditInputError('Cần ít nhất "file" hoặc "violations"')

  const files: SourceFile[] = []
  if (file) {
    files.push(await loadSource(root, await resolveEditableFile(root, file)))
  } else {
    const baseDir = await resolveExistingDir(root, searchPath)
    const found = await collectFiles(baseDir, { include: (name) => SOURCE_FILE.test(name) && !TEST_FILE.test(name) })
    for (const { absolutePath } of found) files.push(await loadSource(root, absolutePath))
  }

  const fixes: A11yPatchPlan['fixes'] = []
  const unresolved: A11yPatchPlan['unresolved'] = []
  const editsByFile = new Map<SourceFile, Edit[]>()
  const handled = new Set<A11yIssue>()

  function resolveIssue(source: SourceFile, issue: A11yIssue, label?: string) {
    if (handled.has(issue)) return // danh sách .map() cho nhiều vi phạm từ cùng một chỗ trong source
    handled.add(issue)
    const { rule, line, snippet } = issue
    const plan = issue.fix(label)
    if ('reason' in plan) {
      unresolved.push({ rule, location: `${source.relativePath}:${line}`, snippet, reason: plan.reason })
      return
    }
    editsByFile.set(source, [...(editsByFile.get(source) ?? []), ...plan.edits])
    fixes.push({ file: source.relativePath, line, rule, description: plan.description })
  }

  if (!violations) {
    for (const source of files) for (const issue of source.issues) if (issue.certain) resolveIssue(source, issue)
  }

  for (const { rule, snippet, label } of violations ?? []) {
    if (rule === 'heading-level-skipped') {
      unresolved.push({ rule, location: null, snippet, reason: 'Đổi cấp heading ảnh hưởng cấu trúc cả trang, cần người quyết định.' })
      continue
    }
    const matches = files
      .flatMap((source) => source.issues.map((issue) => ({ source, issue, score: matchScore(issue, snippet) })))
      .filter(({ issue, score }) => score !== null && (issue.rule === rule || issue.rule === 'clickable-non-interactive'))
    const best = Math.max(...matches.map(({ score }) => score ?? 0))
    const winners = matches.filter(({ score }) => score === best)
    const [winner] = winners
    if (winner && winners.length === 1) {
      resolveIssue(winner.source, winner.issue, label)
    } else {
      const places = winners.map(({ source, issue }) => `${source.relativePath}:${issue.line}`).join(', ')
      unresolved.push({
        rule,
        location: null,
        snippet,
        reason: winner ? `Khớp nhiều chỗ trong source: ${places}. Gọi lại kèm "file".` : 'Không tìm thấy phần tử tương ứng trong source.',
      })
    }
  }

  const changes: FileChange[] = []
  for (const [{ relativePath, absolutePath, source }, edits] of editsByFile) {
    const after = applyEdits(source, edits)
    if (syntaxErrorCount(relativePath, after) > 0) throw new AuditInputError(`Patch cho "${relativePath}" sinh ra code sai cú pháp, đã bỏ`)
    changes.push({ relativePath, absolutePath, before: source, after })
  }
  return { diff: changes.map(toUnifiedDiff).join(''), fixes, unresolved, changes }
}

/** Ghi patch đã duyệt. File bị sửa trong lúc chờ duyệt thì không ghi file nào cả. */
export async function applyA11yPatch(root: string, { changes }: A11yPatchPlan): Promise<void> {
  for (const { relativePath, before } of changes) {
    const current = await readFile(await resolveEditableFile(root, relativePath), 'utf8')
    if (current !== before) throw new AuditInputError(`"${relativePath}" đã đổi trong lúc chờ duyệt, chưa ghi gì. Hãy đề xuất lại.`)
  }
  for (const { absolutePath, after } of changes) await writeFile(absolutePath, after, 'utf8')
}

export function toPatchOutput({ diff, fixes, unresolved }: A11yPatchPlan, applied: boolean, message: string): A11yPatchOutput {
  return { applied, message, diff, fixes, unresolved }
}
