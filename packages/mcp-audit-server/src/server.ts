import { McpServer } from '@modelcontextprotocol/server'
import { getAuditRoot } from './lib/paths.js'
import { registerAuditWcagButtons } from './tools/auditWcagButtons.js'
import { registerCheckEnvLeaks } from './tools/checkEnvLeaks.js'

export function createAuditServer(root: string = getAuditRoot()): McpServer {
  const server = new McpServer({ name: 'lab6-mcp-audit-server', version: '0.1.0' })
  registerCheckEnvLeaks(server, root)
  registerAuditWcagButtons(server, root)
  return server
}
