import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { scanSourceAst } from '../src/lib/astSecrets.js'
import { runScanEnvSecrets, ScanEnvSecretsOutputSchema, scanEnvSecrets } from '../src/tools/scanEnvSecrets.js'
import { FIXTURE_DIRS, PACKAGE_ROOT, REPO_ROOT } from './helpers.js'

const FIXTURE = 'packages/mcp-dev-agent/fixtures/leaky-secrets'

const tempDirs: string[] = []
async function tempProject(files: Record<string, string>): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'lab6-secrets-'))
  tempDirs.push(dir)
  for (const [name, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(dir, name)), { recursive: true })
    await writeFile(path.join(dir, name), content)
  }
  return dir
}
afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('scan_env_secrets trên fixture gài lỗi', () => {
  it('bắt đúng từng lỗi ở đúng dòng, các dòng viết đúng không bị báo', async () => {
    const report = await scanEnvSecrets(REPO_ROOT, FIXTURE)

    expect(report.findings.map(({ rule, source, detector, file, line }) => ({ rule, source, detector, file, line }))).toEqual([
      { rule: 'hardcoded-secret', source: 'regex', detector: 'env-template-value', file: '.env.example', line: 3 },
      { rule: 'hardcoded-secret', source: 'regex', detector: 'aws-access-key', file: 'src/client.ts', line: 2 },
      { rule: 'hardcoded-secret', source: 'ast', detector: 'aws-access-key', file: 'src/client.ts', line: 5 },
      { rule: 'hardcoded-secret', source: 'ast', detector: 'env-fallback', file: 'src/client.ts', line: 8 },
      { rule: 'unmasked-token', source: 'ast', detector: 'logged-secret', file: 'src/client.ts', line: 11 },
      { rule: 'hardcoded-secret', source: 'ast', detector: 'authorization-header', file: 'src/client.ts', line: 12 },
    ])
    expect(report.findingCount).toBe(6)
  })

  it('kết quả không chứa nguyên secret nào của fixture', async () => {
    const source = await readFile(path.join(PACKAGE_ROOT, 'fixtures/leaky-secrets/src/client.ts'), 'utf8')
    const secrets = [...source.matchAll(/(?:AKIA|q8Zr)\w{10,}/g)].map(([secret]) => secret)
    const output = JSON.stringify(await runScanEnvSecrets(REPO_ROOT, { path: FIXTURE }))

    expect(secrets).toHaveLength(3)
    for (const secret of secrets) expect(output).not.toContain(secret)
  })
})

describe('AST', () => {
  // Ghép lúc chạy để chính file test này không bị quét ra lỗi.
  const VALUE = ['q8Zr4Lm2', 'Vx9Tn6'].join('')
  const detectors = (source: string, file = 'a.tsx') => scanSourceAst(file, source).map((finding) => finding.detector)

  it.each([
    ['template literal', `const dbPassword = \`q8Zr\${'4Lm2'}Vx9Tn6\``, 'sensitive-assignment'],
    ['thuộc tính object có dấu nháy', `const c = { 'api_key': 'q8Zr4' + 'Lm2Vx9Tn6' }`, 'sensitive-assignment'],
    ['JSX attribute', `const a = <Map apiKey={'${VALUE}'} />`, 'sensitive-assignment'],
    ['gán qua thuộc tính', `config.accessToken = '${VALUE}'`, 'sensitive-assignment'],
    ['|| với import.meta.env', `const x = import.meta.env.VITE_TOKEN || '${VALUE}'`, 'env-fallback'],
    ['log trong template', 'logger.info(`t=${user.idToken}`)', 'logged-secret'],
  ])('bắt được: %s', (_label, source, detector) => {
    expect(detectors(source)).toEqual([detector])
  })

  it.each([
    ['câu thông báo', `const password = 'Mật khẩu tối thiểu 6 ký tự'`],
    ['giá trị mẫu', `const apiKey = 'your-api-key-12345'`],
    ['biến đếm', 'console.log(tokenCount, tokens.length)'],
    ['đã che', 'console.error(maskSecret(token))'],
    ['đọc từ env', 'const apiSecret = process.env.API_SECRET'],
    ['chuỗi trong comment', `// const apiSecret = '${VALUE}'`],
  ])('không báo nhầm: %s', (_label, source) => {
    expect(detectors(source)).toEqual([])
  })

  it('file sai cú pháp không làm hỏng lượt quét', () => {
    expect(() => scanSourceAst('hong.ts', 'const a = {{{ "')).not.toThrow()
  })
})

describe('.env và .gitignore', () => {
  it('.env chưa bị ignore → báo tên file, không đọc nội dung', async () => {
    const value = ['noi', 'dung', 'rieng', '42'].join('-')
    const root = await tempProject({ 'apps/api/.env': `API_SECRET=${value}`, '.gitignore': 'dist/\n' })
    const result = await runScanEnvSecrets(root, {})

    expect(result.structuredContent).toMatchObject({
      findings: [{ rule: 'env-not-ignored', source: 'gitignore', file: 'apps/api/.env', severity: 'high' }],
    })
    expect(JSON.stringify(result)).not.toContain(value)
  })

  it('.env đã bị ignore → sạch', async () => {
    const root = await tempProject({ '.env': 'API_SECRET=x', '.env.example': 'API_SECRET=\n', '.gitignore': '.env\n.env.*\n!.env.example\n' })
    expect((await scanEnvSecrets(root)).findings).toEqual([])
  })
})

describe('handler của tool', () => {
  it('structuredContent khớp outputSchema', async () => {
    const result = await runScanEnvSecrets(REPO_ROOT, { path: FIXTURE })
    expect(result.isError).toBeUndefined()
    expect(ScanEnvSecretsOutputSchema.parse(result.structuredContent)).toEqual(result.structuredContent)
  })

  it.each(['../..', 'khong-ton-tai'])('path %s → isError: true, không throw', async (target) => {
    const result = await runScanEnvSecrets(REPO_ROOT, { path: target })
    expect(result.isError).toBe(true)
    expect(result.structuredContent).toBeUndefined()
  })

  it('source thật của repo (bỏ fixture) sạch', async () => {
    expect((await scanEnvSecrets(REPO_ROOT, '.', FIXTURE_DIRS)).findings).toEqual([])
  })
})
