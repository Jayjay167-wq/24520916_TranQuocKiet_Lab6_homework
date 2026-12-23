import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createInterface } from 'node:readline'
import { afterEach, describe, expect, it } from 'vitest'
import { PACKAGE_ROOT, REPO_ROOT } from './helpers.js'

type RpcMessage = { jsonrpc?: string; id?: number; result?: Record<string, unknown>; error?: unknown }

let child: ChildProcessWithoutNullStreams | undefined
afterEach(() => {
  child?.kill()
})

/** Chạy server như MCP client thật: ghi JSON-RPC vào stdin, đọc từng dòng stdout. */
function startServer() {
  const server = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
    cwd: PACKAGE_ROOT,
    env: { ...process.env, MCP_AUDIT_ROOT: REPO_ROOT },
  })
  child = server
  const stdoutLines: string[] = []
  let stderr = ''
  const waiting = new Map<number, (message: RpcMessage) => void>()
  server.stderr.on('data', (chunk: Buffer) => {
    stderr += chunk.toString()
  })
  createInterface({ input: server.stdout }).on('line', (line) => {
    stdoutLines.push(line)
    const message = JSON.parse(line) as RpcMessage
    if (message.id !== undefined) waiting.get(message.id)?.(message)
  })

  let nextId = 0
  const send = (message: object) => server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)
  return {
    stdoutLines,
    stderr: () => stderr,
    notify: (method: string) => send({ method }),
    request: (method: string, params: object = {}) =>
      new Promise<RpcMessage>((resolve) => {
        const id = ++nextId
        waiting.set(id, resolve)
        send({ id, method, params })
      }),
  }
}

describe('server stdio', () => {
  it('khai tool chỉ đọc có outputSchema, gọi được, và stdout chỉ có JSON-RPC', async () => {
    const server = startServer()
    await server.request('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'vitest', version: '1.0.0' },
    })
    server.notify('notifications/initialized')

    const list = await server.request('tools/list')
    expect(list.result?.tools).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'scan_env_secrets',
          annotations: expect.objectContaining({ readOnlyHint: true }),
          outputSchema: expect.objectContaining({ type: 'object' }),
        }),
        expect.objectContaining({
          name: 'audit_wcag_route',
          annotations: expect.objectContaining({ readOnlyHint: true }),
          outputSchema: expect.objectContaining({ required: ['violationCount', 'violations'] }),
        }),
      ]),
    )

    const ok = await server.request('tools/call', {
      name: 'scan_env_secrets',
      arguments: { path: 'packages/mcp-dev-agent/fixtures/leaky-secrets' },
    })
    expect(ok.result?.structuredContent).toMatchObject({ findingCount: 6 })

    const failed = await server.request('tools/call', { name: 'scan_env_secrets', arguments: { path: '../..' } })
    expect(failed.result?.isError).toBe(true)

    expect(server.stdoutLines).toHaveLength(4)
    for (const line of server.stdoutLines) expect(JSON.parse(line)).toMatchObject({ jsonrpc: '2.0' })
    expect(server.stderr()).toContain('[mcp-dev-agent] stdio')
  })
})
