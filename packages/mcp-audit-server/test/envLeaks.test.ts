import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { EnvLeakReportSchema, maskSecret, scanEnvLeaks } from '../src/audits/envLeaks.js'
import { runCheckEnvLeaks } from '../src/tools/checkEnvLeaks.js'
import { FIXTURE_DIR, PACKAGE_ROOT, REPO_ROOT } from './helpers.js'

// Ghép lúc chạy để chính file test không chứa nguyên chuỗi key (nếu không, quét cả repo sẽ báo file này).
const FIXTURE_AWS_KEY = ['AKIA', 'IOSFODNN7', 'EXAMPLE'].join('')

const tempDirs: string[] = []
async function tempProject(files: Record<string, string>): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'lab6-env-'))
  tempDirs.push(dir)
  for (const [name, content] of Object.entries(files)) await writeFile(path.join(dir, name), content)
  return dir
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('check_env_leaks trên fixture gài lỗi', () => {
  it('bắt AWS key giả, mật khẩu cứng và URL herokuapp ở đúng dòng', async () => {
    const report = await scanEnvLeaks(PACKAGE_ROOT, FIXTURE_DIR)
    const brief = report.findings
      .filter((finding) => finding.rule !== 'env-not-ignored') // package không có .gitignore riêng
      .map(({ rule, detector, file, line }) => ({ rule, detector, file, line }))

    expect(brief).toEqual([
      { rule: 'hardcoded-secret', detector: 'aws-access-key', file: 'src/config.ts', line: 3 },
      { rule: 'hardcoded-secret', detector: 'generic-secret', file: 'src/config.ts', line: 4 },
      { rule: 'herokuapp-url', detector: 'herokuapp-url', file: 'src/config.ts', line: 5 },
    ])
    // Dòng đọc từ process.env không bị báo.
    expect(brief.some((finding) => finding.line === 8)).toBe(false)
  })

  it('không bao giờ trả nguyên secret trong evidence', async () => {
    const report = await scanEnvLeaks(PACKAGE_ROOT, FIXTURE_DIR)
    const serialized = JSON.stringify(report)

    expect(serialized).not.toContain(FIXTURE_AWS_KEY)
    expect(serialized).not.toContain('Lab6-Hardcoded-P@ssw0rd!')
    expect(maskSecret(FIXTURE_AWS_KEY)).toBe('AKIA…(20 ký tự)')
  })
})

describe('check_env_leaks: rule .env chưa bị ignore', () => {
  it('báo .env khi .gitignore không chặn', async () => {
    const root = await tempProject({ '.env': 'API_SECRET=x', '.gitignore': 'node_modules/\n' })
    const report = await scanEnvLeaks(root)

    expect(report.findings).toContainEqual(
      expect.objectContaining({ rule: 'env-not-ignored', file: '.env', severity: 'high' }),
    )
  })

  it('không báo khi .gitignore có .env / .env.* và luôn bỏ qua .env.example', async () => {
    const root = await tempProject({
      '.env': 'API_SECRET=x',
      '.env.local': 'X=1',
      '.env.example': 'API_SECRET=',
      '.gitignore': '.env\n.env.*\n!.env.example\n',
    })
    const report = await scanEnvLeaks(root)

    expect(report.findings).toEqual([])
  })

  it('cảnh báo sớm khi chưa có .env nhưng .gitignore cũng chưa có rule', async () => {
    const root = await tempProject({ 'index.ts': 'export {}', '.gitignore': 'dist/\n' })
    const report = await scanEnvLeaks(root)

    expect(report.findings).toEqual([expect.objectContaining({ rule: 'env-not-ignored', file: '.gitignore', severity: 'medium' })])
  })
})

describe('runCheckEnvLeaks (handler của tool MCP)', () => {
  it('structuredContent khớp outputSchema', async () => {
    const result = await runCheckEnvLeaks(PACKAGE_ROOT, { path: FIXTURE_DIR })

    expect(result.isError).toBeUndefined()
    expect(EnvLeakReportSchema.safeParse(result.structuredContent).success).toBe(true)
  })

  it('đường dẫn ra ngoài root → isError: true, không throw', async () => {
    const result = await runCheckEnvLeaks(PACKAGE_ROOT, { path: '../../..' })

    expect(result.isError).toBe(true)
    expect(result.structuredContent).toBeUndefined()
  })

  it('source thật của repo (bỏ fixture) không có secret', async () => {
    const report = await scanEnvLeaks(REPO_ROOT, '.', ['packages/mcp-audit-server/fixtures'])

    expect(report.findings).toEqual([])
  })
})
