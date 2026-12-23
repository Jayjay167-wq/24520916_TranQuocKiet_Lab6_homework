import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PACKAGE_ROOT, REPO_ROOT } from './helpers.js'
import { connectStdio } from './stdioClient.js'

let client: Awaited<ReturnType<typeof connectStdio>> | undefined
afterEach(() => client?.close())

describe('server stdio', () => {
  it('khai đủ 3 tool với đúng quyền, gọi được, và stdout chỉ có JSON-RPC', async () => {
    client = await connectStdio({ root: REPO_ROOT })

    const list = await client.request('tools/list')
    const tools = list.result?.tools as Array<{ name: string; annotations: { readOnlyHint: boolean }; outputSchema?: object }>
    expect(tools.map(({ name, annotations }) => [name, annotations.readOnlyHint])).toEqual([
      ['scan_env_secrets', true],
      ['audit_wcag_route', true],
      ['propose_a11y_patch', false],
    ])
    for (const tool of tools) expect(tool.outputSchema, tool.name).toMatchObject({ type: 'object' })

    const ok = await client.callTool('scan_env_secrets', { path: 'packages/mcp-dev-agent/fixtures/leaky-secrets' })
    expect(ok.result?.structuredContent).toMatchObject({ findingCount: 6 })
    const failed = await client.callTool('scan_env_secrets', { path: '../..' })
    expect(failed.result?.isError).toBe(true)

    expect(client.stdoutLines).toHaveLength(4)
    for (const line of client.stdoutLines) expect(JSON.parse(line)).toMatchObject({ jsonrpc: '2.0' })
    expect(client.stderr()).toContain('[mcp-dev-agent] stdio')
  })
})

describe('propose_a11y_patch qua MCP: chỉ ghi khi người dùng duyệt', () => {
  const FILE = 'src/BrokenPost.tsx'
  let root = ''
  let original = ''
  const source = () => readFile(path.join(root, FILE), 'utf8')

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'lab6-mcp-'))
    await cp(path.join(PACKAGE_ROOT, 'fixtures/a11y-app'), root, { recursive: true })
    original = await source()
  })
  afterEach(() => rm(root, { recursive: true, force: true }))

  it('mặc định (không apply) → chỉ trả diff, không hỏi, file không đổi', async () => {
    const onElicit = vi.fn(() => ({ action: 'accept', content: { approve: true } }))
    client = await connectStdio({ root, onElicit })
    const { result } = await client.callTool('propose_a11y_patch', { file: FILE })

    expect(result?.structuredContent).toMatchObject({ applied: false, diff: expect.stringContaining(`+++ b/${FILE}`) })
    expect(onElicit).not.toHaveBeenCalled()
    expect(await source()).toBe(original)
  })

  it('duyệt → người dùng thấy đúng diff, file được ghi', async () => {
    const onElicit = vi.fn((_message: string) => ({ action: 'accept', content: { approve: true } }))
    client = await connectStdio({ root, onElicit })
    const { result } = await client.callTool('propose_a11y_patch', { file: FILE, apply: true })

    expect(result?.structuredContent).toMatchObject({ applied: true })
    const { diff } = result?.structuredContent as { diff: string }
    expect(onElicit).toHaveBeenCalledTimes(1)
    expect(onElicit.mock.calls[0]?.[0]).toContain(diff)
    expect(await source()).toContain('<button type="button" className="more"')
  })

  it.each([
    ['bấm từ chối', { action: 'decline' }],
    ['đóng hộp thoại', { action: 'cancel' }],
    ['gửi form nhưng approve = false', { action: 'accept', content: { approve: false } }],
    ['trả lời sai dạng', { action: 'accept', content: { approve: 'yes' } }],
  ])('%s → file không đổi', async (_label, answer) => {
    client = await connectStdio({ root, onElicit: () => answer })
    const { result } = await client.callTool('propose_a11y_patch', { file: FILE, apply: true })

    expect(result?.structuredContent).not.toMatchObject({ applied: true })
    expect(await source()).toBe(original)
  })

  it('source đổi trong lúc hộp thoại đang mở → isError, không ghi đè', async () => {
    const edited = original.replace('Xem thêm', 'Đọc tiếp').replace('className="more"', 'className="more big"')
    client = await connectStdio({
      root,
      onElicit: async () => {
        await writeFile(path.join(root, FILE), edited)
        return { action: 'accept', content: { approve: true } }
      },
    })
    const { result } = await client.callTool('propose_a11y_patch', { file: FILE, apply: true })

    expect(result?.isError).toBe(true)
    expect(await source()).toBe(edited)
  })

  it('client không hỗ trợ hỏi người dùng → không ghi được', async () => {
    client = await connectStdio({ root })
    const { result } = await client.callTool('propose_a11y_patch', { file: FILE, apply: true })

    expect(result?.isError).toBe(true)
    expect(JSON.stringify(result?.content)).toContain('elicitation')
    expect(await source()).toBe(original)
  })
})
