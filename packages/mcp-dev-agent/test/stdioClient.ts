import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { PACKAGE_ROOT } from './helpers.js'

type RpcMessage = {
  jsonrpc?: string
  id?: number | string
  method?: string
  params?: { message?: string }
  result?: { structuredContent?: unknown; isError?: boolean; [key: string]: unknown }
  error?: { message: string }
}

type ClientOptions = {
  root: string
  /** Giả người dùng trả lời hộp thoại duyệt. Không truyền = client không hỗ trợ elicitation. */
  onElicit?: (message: string) => Promise<object> | object
}

/** MCP client tối giản nói JSON-RPC thẳng với tiến trình server thật, để kiểm được từng dòng stdout. */
export async function connectStdio({ root, onElicit }: ClientOptions) {
  const server = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
    cwd: PACKAGE_ROOT,
    env: { ...process.env, MCP_AUDIT_ROOT: root },
  })
  const stdoutLines: string[] = []
  let stderr = ''
  let nextId = 0
  const waiting = new Map<unknown, (message: RpcMessage) => void>()
  const send = (message: object) => server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)

  server.stderr.on('data', (chunk: Buffer) => {
    stderr += chunk.toString()
  })
  createInterface({ input: server.stdout }).on('line', (line) => {
    stdoutLines.push(line)
    const message = JSON.parse(line) as RpcMessage
    if (message.method === 'elicitation/create' && onElicit) {
      void Promise.resolve(onElicit(message.params?.message ?? '')).then((result) => send({ id: message.id, result }))
    } else {
      waiting.get(message.id)?.(message)
    }
  })

  const request = (method: string, params: object = {}) =>
    new Promise<RpcMessage>((resolve) => {
      const id = ++nextId
      waiting.set(id, resolve)
      send({ id, method, params })
    })

  await request('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: onElicit ? { elicitation: {} } : {},
    clientInfo: { name: 'vitest', version: '1.0.0' },
  })
  send({ method: 'notifications/initialized' })

  return {
    stdoutLines,
    stderr: () => stderr,
    request,
    callTool: (name: string, args: object) => request('tools/call', { name, arguments: args }),
    close: () => server.kill(),
  }
}
