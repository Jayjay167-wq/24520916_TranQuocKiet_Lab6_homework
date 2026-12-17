import type { CallToolResult, McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { EnvLeakReportSchema, scanEnvLeaks } from '../audits/envLeaks.js'
import { errorResult, successResult } from './result.js'

export const CheckEnvLeaksInputSchema = z.object({
  path: z.string().default('.').describe('Thư mục cần quét, tương đối so với MCP_AUDIT_ROOT'),
  ignore: z
    .array(z.string())
    .default([])
    .describe('Thư mục con bỏ qua, ví dụ ["packages/mcp-audit-server/fixtures"]'),
})

export type CheckEnvLeaksInput = z.input<typeof CheckEnvLeaksInputSchema>

export async function runCheckEnvLeaks(root: string, input: CheckEnvLeaksInput): Promise<CallToolResult> {
  try {
    const { path, ignore } = CheckEnvLeaksInputSchema.parse(input)
    const report = await scanEnvLeaks(root, path, ignore)
    const { high, medium } = report.summary
    return successResult(
      `check_env_leaks: ${report.scannedFiles} file, ${high} lỗi nghiêm trọng, ${medium} cảnh báo.`,
      report,
    )
  } catch (error) {
    return errorResult(error)
  }
}

export function registerCheckEnvLeaks(server: McpServer, root: string): void {
  server.registerTool(
    'check_env_leaks',
    {
      title: 'Check env leaks',
      description:
        'Quét secret viết cứng (AWS/Google/Stripe/LLM key, private key, Mongo URI có mật khẩu, biến *SECRET/*PASSWORD/*TOKEN gán chuỗi), ' +
        'URL *.herokuapp.com và file .env chưa bị .gitignore chặn. Bằng chứng luôn được che bớt.',
      inputSchema: CheckEnvLeaksInputSchema,
      outputSchema: EnvLeakReportSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (input) => runCheckEnvLeaks(root, input),
  )
}
