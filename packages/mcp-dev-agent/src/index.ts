#!/usr/bin/env node
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { getAuditRoot } from '../../mcp-audit-server/src/lib/paths.js'
import { SERVER_NAME } from './lib/serverName.js'
import { createDevAgentServer } from './server.js'

// stdout chỉ dành cho JSON-RPC. Lỡ tay console.log/info/debug ở đâu cũng bị đẩy sang stderr.
const toStderr = (...args: unknown[]) => console.error(...args)
console.log = toStderr
console.info = toStderr
console.debug = toStderr

const root = getAuditRoot()
console.error(`[${SERVER_NAME}] stdio, root=${root}`)
await serveStdio(() => createDevAgentServer(root))
