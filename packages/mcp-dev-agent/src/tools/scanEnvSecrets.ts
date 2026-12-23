import type { CallToolResult, McpServer } from '@modelcontextprotocol/server'
import path from 'node:path'
import { z } from 'zod'
import { maskSecret, scanEnvLeaks } from '../../../mcp-audit-server/src/audits/envLeaks.js'
import { resolveExistingDir } from '../../../mcp-audit-server/src/lib/paths.js'
import { collectFiles, readTextFile } from '../../../mcp-audit-server/src/lib/walk.js'
import { errorResult, successResult } from '../../../mcp-audit-server/src/tools/result.js'
import { isSensitiveName, looksLikeSecret, scanSourceAst } from '../lib/astSecrets.js'
import { SERVER_NAME } from '../lib/serverName.js'

export const ScanEnvSecretsInputSchema = z.object({
  path: z.string().default('.').describe('Thư mục cần quét, tương đối so với MCP_AUDIT_ROOT (mặc định: gốc repo)'),
  ignore: z
    .array(z.string())
    .default([])
    .describe('Thư mục con bỏ qua (tương đối so với path), ví dụ ["packages/mcp-dev-agent/fixtures"]'),
})

export const SecretFindingSchema = z.object({
  rule: z.enum(['hardcoded-secret', 'unmasked-token', 'env-not-ignored']),
  severity: z.enum(['high', 'medium']),
  source: z.enum(['regex', 'ast', 'gitignore']).describe('Cách phát hiện'),
  detector: z.string(),
  file: z.string().describe('Đường dẫn tương đối so với thư mục quét'),
  line: z.number().int().positive().nullable(),
  evidence: z.string().describe('Bằng chứng đã che bớt, không bao giờ chứa nguyên secret'),
  message: z.string(),
})

export const ScanEnvSecretsOutputSchema = z.object({
  path: z.string(),
  scannedFiles: z.number().int().nonnegative(),
  findingCount: z.number().int().nonnegative(),
  findings: z.array(SecretFindingSchema),
})

export type SecretFinding = z.infer<typeof SecretFindingSchema>
export type ScanEnvSecretsOutput = z.infer<typeof ScanEnvSecretsOutputSchema>

const AST_EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs'])
const ENV_TEMPLATE = /^\.env\.(?:example|sample|template)$/
const ENV_LINE = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(["']?)(.*?)\2\s*$/

/** File mẫu (.env.example) được commit nên không được chứa giá trị thật. File .env thật thì không bao giờ đọc. */
function scanEnvTemplate(file: string, text: string): SecretFinding[] {
  return text.split(/\r?\n/).flatMap((content, index): SecretFinding[] => {
    const [, name, , value] = ENV_LINE.exec(content) ?? []
    if (!name || !value || !isSensitiveName(name) || !looksLikeSecret(value)) return []
    return [
      {
        rule: 'hardcoded-secret',
        severity: 'high',
        source: 'regex',
        detector: 'env-template-value',
        file,
        line: index + 1,
        evidence: maskSecret(value),
        message: `"${name}" trong file env mẫu có vẻ là giá trị thật. Để trống, và thu hồi (rotate) key nếu đã commit.`,
      },
    ]
  })
}

export async function scanEnvSecrets(root: string, target = '.', ignore: readonly string[] = []): Promise<ScanEnvSecretsOutput> {
  // Lớp 1: regex + kiểm .gitignore, dùng lại từ mcp-audit-server.
  const base = await scanEnvLeaks(root, target, ignore)
  const findings = base.findings.flatMap(({ rule, ...finding }): SecretFinding[] => {
    if (rule === 'hardcoded-secret') return [{ ...finding, rule, source: 'regex' }]
    if (rule === 'env-not-ignored') return [{ ...finding, rule, source: 'gitignore' }]
    return []
  })

  // Lớp 2: AST. Dòng đã bị regex báo thì không báo lại.
  const seen = new Set(findings.map(({ rule, file, line }) => `${rule}:${file}:${line}`))
  const baseDir = await resolveExistingDir(root, target)
  const files = await collectFiles(baseDir, {
    ignore,
    include: (file) => AST_EXTENSIONS.has(path.posix.extname(file)) || ENV_TEMPLATE.test(path.posix.basename(file)),
  })
  for (const file of files) {
    const text = await readTextFile(file)
    if (text === null) continue
    const found = ENV_TEMPLATE.test(path.posix.basename(file.relativePath))
      ? scanEnvTemplate(file.relativePath, text)
      : scanSourceAst(file.relativePath, text).map(
          (finding): SecretFinding => ({
            ...finding,
            source: 'ast',
            severity: finding.rule === 'unmasked-token' ? 'medium' : 'high',
            file: file.relativePath,
          }),
        )
    for (const finding of found) {
      const key = `${finding.rule}:${finding.file}:${finding.line}`
      if (seen.has(key)) continue
      seen.add(key)
      findings.push(finding)
    }
  }

  findings.sort((a, b) => a.file.localeCompare(b.file) || (a.line ?? 0) - (b.line ?? 0))
  return { path: base.path, scannedFiles: base.scannedFiles, findingCount: findings.length, findings }
}

export async function runScanEnvSecrets(root: string, input: z.input<typeof ScanEnvSecretsInputSchema>): Promise<CallToolResult> {
  try {
    const { path: target, ignore } = ScanEnvSecretsInputSchema.parse(input)
    const report = await scanEnvSecrets(root, target, ignore)
    return successResult(`scan_env_secrets: ${report.scannedFiles} file, ${report.findingCount} vấn đề.`, report)
  } catch (error) {
    return errorResult(error, SERVER_NAME)
  }
}

export function registerScanEnvSecrets(server: McpServer, root: string): void {
  server.registerTool(
    'scan_env_secrets',
    {
      title: 'Scan env secrets',
      description:
        'Tìm secret lộ trong repo, chỉ đọc. Regex bắt key có định dạng riêng; AST bắt key bị cắt thành nhiều chuỗi, ' +
        'secret làm giá trị dự phòng của process.env, header Authorization viết cứng và token ghi ra log chưa che. ' +
        'Báo cả file .env chưa bị .gitignore chặn (không đọc nội dung) và giá trị thật trong .env.example.',
      inputSchema: ScanEnvSecretsInputSchema,
      outputSchema: ScanEnvSecretsOutputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (input) => runScanEnvSecrets(root, input),
  )
}
