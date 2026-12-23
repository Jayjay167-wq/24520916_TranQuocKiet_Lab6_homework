import { McpServer } from '@modelcontextprotocol/server'
import { getAuditRoot } from '../../mcp-audit-server/src/lib/paths.js'
import { SERVER_NAME } from './lib/serverName.js'
import { registerAuditWcagRoute } from './tools/auditWcagRoute.js'
import { registerProposeA11yPatch } from './tools/proposeA11yPatch.js'
import { registerScanEnvSecrets } from './tools/scanEnvSecrets.js'

export function createDevAgentServer(root: string = getAuditRoot()): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: '0.1.0' })
  registerScanEnvSecrets(server, root)
  registerAuditWcagRoute(server)
  registerProposeA11yPatch(server, root)
  return server
}
