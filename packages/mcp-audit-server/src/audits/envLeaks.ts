import path from 'node:path'
import { z } from 'zod'
import { isIgnored, loadGitignore } from '../lib/gitignore.js'
import { resolveExistingDir, toPosix } from '../lib/paths.js'
import { collectFiles, lineOf, readTextFile } from '../lib/walk.js'

export const EnvLeakFindingSchema = z.object({
  rule: z.enum(['hardcoded-secret', 'herokuapp-url', 'env-not-ignored']),
  severity: z.enum(['high', 'medium']),
  file: z.string().describe('Đường dẫn tương đối so với thư mục quét'),
  line: z.number().int().positive().nullable(),
  detector: z.string().describe('Mẫu nào bắt được, ví dụ aws-access-key'),
  evidence: z.string().describe('Bằng chứng đã che bớt, không bao giờ chứa nguyên secret'),
  message: z.string(),
})

export const EnvLeakReportSchema = z.object({
  path: z.string(),
  scannedFiles: z.number().int().nonnegative(),
  findings: z.array(EnvLeakFindingSchema),
  summary: z.object({
    high: z.number().int().nonnegative(),
    medium: z.number().int().nonnegative(),
    total: z.number().int().nonnegative(),
  }),
})

export type EnvLeakFinding = z.infer<typeof EnvLeakFindingSchema>
export type EnvLeakReport = z.infer<typeof EnvLeakReportSchema>

type SecretDetector = {
  id: string
  label: string
  regex: RegExp
  /** Nhóm regex chứa giá trị secret (mặc định cả match). */
  valueGroup?: number
  /** Bỏ qua giá trị rõ ràng là placeholder / dữ liệu test. */
  skipPlaceholders?: boolean
}

export const SECRET_DETECTORS: readonly SecretDetector[] = [
  { id: 'aws-access-key', label: 'AWS access key', regex: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { id: 'google-api-key', label: 'Google / Firebase API key', regex: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  {
    id: 'private-key',
    label: 'Private key (PEM)',
    regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----(?:\\n|\s)+[A-Za-z0-9+/=]{40,}/g,
  },
  { id: 'stripe-key', label: 'Stripe secret key', regex: /\b[sr]k_(?:live|test)_[0-9A-Za-z]{16,}\b/g },
  { id: 'llm-api-key', label: 'OpenAI / Anthropic API key', regex: /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{24,}\b/g },
  {
    id: 'mongodb-credentials',
    label: 'MongoDB URI có user:password',
    regex: /mongodb(?:\+srv)?:\/\/[^\s:/@'"`]+:([^\s@'"`]+)@/g,
    valueGroup: 1,
    skipPlaceholders: true,
  },
  {
    id: 'generic-secret',
    label: 'Gán chuỗi cứng cho biến secret/password/token/api key',
    // (?<![\w-]) chặn match giữa chuỗi như 'current-password' : 'new-password' (autoComplete).
    regex: /(?<![\w-])["']?[A-Za-z0-9_]*(?:secret|password|passwd|api_?key|apikey|token)[A-Za-z0-9_]*["']?\s*[:=]\s*["'`]([^"'`\s]{12,})["'`]/gi,
    valueGroup: 1,
    skipPlaceholders: true,
  },
]

export const PLACEHOLDER_HINTS = /(test|fake|example|dummy|placeholder|sample|changeme|your[-_]|xxx|\.\.\.|<|\$\{)|^(?:pass(?:word)?|pwd|secret|.{0,5})$/i
const HEROKU_URL = /https?:\/\/[a-z0-9.-]+\.herokuapp\.com\b[^\s'"`)]*/gi

const TEXT_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.html', '.css', '.md', '.yml', '.yaml', '.toml', '.txt'])
const SKIPPED_FILES = new Set(['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock'])
const ENV_FILE = /^\.env(?:\..+)?$/
const ENV_TEMPLATE = /^\.env\.(?:example|sample|template)$/

/** Che secret: chỉ giữ 4 ký tự đầu + độ dài, đủ để tìm lại trong code mà không lộ giá trị. */
export function maskSecret(value: string): string {
  return `${value.slice(0, 4)}…(${value.length} ký tự)`
}

function isEnvFile(relativePath: string): boolean {
  return ENV_FILE.test(path.posix.basename(relativePath))
}

function shouldScanContent(relativePath: string): boolean {
  const base = path.posix.basename(relativePath)
  if (SKIPPED_FILES.has(base)) return false
  return TEXT_EXTENSIONS.has(path.posix.extname(base))
}

function scanContent(relativePath: string, text: string): EnvLeakFinding[] {
  const findings: EnvLeakFinding[] = []

  for (const detector of SECRET_DETECTORS) {
    for (const match of text.matchAll(detector.regex)) {
      const value = match[detector.valueGroup ?? 0] ?? match[0]
      if (detector.skipPlaceholders && PLACEHOLDER_HINTS.test(value)) continue
      findings.push({
        rule: 'hardcoded-secret',
        severity: 'high',
        file: relativePath,
        line: lineOf(text, match.index),
        detector: detector.id,
        evidence: maskSecret(value),
        message: `${detector.label} nằm cứng trong source. Chuyển vào env server và thu hồi (rotate) key này.`,
      })
    }
  }

  for (const match of text.matchAll(HEROKU_URL)) {
    findings.push({
      rule: 'herokuapp-url',
      severity: 'medium',
      file: relativePath,
      line: lineOf(text, match.index),
      detector: 'herokuapp-url',
      evidence: match[0],
      message: 'URL *.herokuapp.com viết cứng (Heroku free đã ngừng). Đọc base URL từ env (VITE_API_URL).',
    })
  }

  return findings
}

export async function scanEnvLeaks(root: string, target = '.', ignore: readonly string[] = []): Promise<EnvLeakReport> {
  const baseDir = await resolveExistingDir(root, target)
  const files = await collectFiles(baseDir, {
    ignore,
    include: (relativePath) => isEnvFile(relativePath) || shouldScanContent(relativePath),
  })

  const findings: EnvLeakFinding[] = []
  // .gitignore đọc ở root audit (gốc repo), path so khớp tính từ root — quét thư mục con vẫn đúng.
  const gitignore = await loadGitignore(root)
  const fromRoot = (relativePath: string) => toPosix(path.relative(root, path.join(baseDir, relativePath)))

  for (const file of files) {
    if (isEnvFile(file.relativePath)) {
      // File .env chứa secret là bình thường, miễn là git không theo dõi nó.
      const base = path.posix.basename(file.relativePath)
      if (!ENV_TEMPLATE.test(base) && (!gitignore || !isIgnored(fromRoot(file.relativePath), gitignore))) {
        findings.push({
          rule: 'env-not-ignored',
          severity: 'high',
          file: file.relativePath,
          line: null,
          detector: 'gitignore',
          evidence: gitignore ? '.gitignore không có rule khớp' : 'thiếu file .gitignore',
          message: 'File env chưa bị .gitignore chặn → dễ bị commit. Thêm ".env" và ".env.*" (kèm "!.env.example") vào .gitignore.',
        })
      }
      continue
    }

    const text = await readTextFile(file)
    if (text !== null) findings.push(...scanContent(file.relativePath, text))
  }

  // Chưa có file .env nào nhưng .gitignore cũng chưa phòng sẵn.
  if (!gitignore || !isIgnored('.env', gitignore)) {
    if (!findings.some((finding) => finding.rule === 'env-not-ignored')) {
      findings.push({
        rule: 'env-not-ignored',
        severity: 'medium',
        file: '.gitignore',
        line: null,
        detector: 'gitignore',
        evidence: gitignore ? 'không có rule cho .env' : 'thiếu file .gitignore',
        message: 'Thêm ".env" và ".env.*" (kèm "!.env.example") vào .gitignore trước khi tạo file env.',
      })
    }
  }

  const high = findings.filter((finding) => finding.severity === 'high').length
  return {
    path: toPosix(path.relative(root, baseDir)) || '.',
    scannedFiles: files.length,
    findings,
    summary: { high, medium: findings.length - high, total: findings.length },
  }
}
