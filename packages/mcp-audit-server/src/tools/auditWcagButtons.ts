import type { CallToolResult, McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { scanWcagButtons, WcagReportSchema } from '../audits/wcagButtons.js'
import { errorResult, successResult } from './result.js'

export const AuditWcagButtonsInputSchema = z.object({
  path: z.string().default('.').describe('Thư mục chứa .tsx/.jsx/.html, tương đối so với MCP_AUDIT_ROOT'),
  ignore: z.array(z.string()).default([]).describe('Thư mục con bỏ qua'),
})

export type AuditWcagButtonsInput = z.input<typeof AuditWcagButtonsInputSchema>

export async function runAuditWcagButtons(root: string, input: AuditWcagButtonsInput): Promise<CallToolResult> {
  try {
    const { path, ignore } = AuditWcagButtonsInputSchema.parse(input)
    const report = await scanWcagButtons(root, path, ignore)
    const { clickableNonInteractive, buttonMissingLabel } = report.summary
    return successResult(
      `audit_wcag_buttons: ${report.scannedFiles} file, ${clickableNonInteractive} div/span có onClick, ${buttonMissingLabel} button thiếu nhãn.`,
      report,
    )
  } catch (error) {
    return errorResult(error)
  }
}

export function registerAuditWcagButtons(server: McpServer, root: string): void {
  server.registerTool(
    'audit_wcag_buttons',
    {
      title: 'Audit WCAG buttons',
      description:
        'Tìm <div>/<span> có onClick (không dùng được bằng bàn phím) và <button> không có tên truy cập được ' +
        '(không text, không aria-label/aria-labelledby/title) trong file .tsx/.jsx/.html.',
      inputSchema: AuditWcagButtonsInputSchema,
      outputSchema: WcagReportSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (input) => runAuditWcagButtons(root, input),
  )
}
