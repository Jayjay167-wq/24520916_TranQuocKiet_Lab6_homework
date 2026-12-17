#!/usr/bin/env node
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { getAuditRoot } from './lib/paths.js'
import { createAuditServer } from './server.js'

// stdout chỉ dành cho JSON-RPC. Lỡ tay console.log/info/debug ở đâu cũng bị đẩy sang stderr.
const toStderr = (...args: unknown[]) => console.error(...args)
console.log = toStderr
console.info = toStderr
console.debug = toStderr

const root = getAuditRoot()
console.error(`[mcp-audit-server] stdio, MCP_AUDIT_ROOT=${root}`)
await serveStdio(() => createAuditServer(root))
