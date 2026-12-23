import type { CallToolResult } from '@modelcontextprotocol/server'
import { AuditInputError } from '../lib/paths.js'

/** Kết quả thành công: text cho model đọc + structuredContent khớp outputSchema. */
export function successResult(summary: string, data: Record<string, unknown>): CallToolResult {
  return {
    content: [{ type: 'text', text: `${summary}\n\n${JSON.stringify(data, null, 2)}` }],
    structuredContent: data,
  }
}

/** Lỗi trả về như kết quả tool (isError: true) để model đọc được, thay vì làm sập phiên MCP. */
export function errorResult(error: unknown, serverName = 'mcp-audit-server'): CallToolResult {
  const message =
    error instanceof AuditInputError
      ? error.message
      : `Lỗi khi audit: ${error instanceof Error ? error.message : String(error)}`
  if (!(error instanceof AuditInputError)) console.error(`[${serverName}]`, error)
  return { content: [{ type: 'text', text: message }], isError: true }
}
