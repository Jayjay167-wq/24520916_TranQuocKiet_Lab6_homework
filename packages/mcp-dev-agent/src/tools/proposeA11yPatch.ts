import { acceptedContent, inputRequired, type McpServer } from '@modelcontextprotocol/server'
import { createHash } from 'node:crypto'
import { z } from 'zod'
import { AuditInputError } from '../../../mcp-audit-server/src/lib/paths.js'
import { errorResult, successResult } from '../../../mcp-audit-server/src/tools/result.js'
import { A11yPatchInputSchema, A11yPatchOutputSchema, applyA11yPatch, planA11yPatch, toPatchOutput } from '../lib/a11yPatch.js'
import { SERVER_NAME } from '../lib/serverName.js'

export const ProposeA11yPatchInputSchema = A11yPatchInputSchema.extend({
  apply: z
    .boolean()
    .default(false)
    .describe('false: chỉ trả diff. true: server hỏi người dùng qua MCP client, được đồng ý mới ghi file.'),
})

const ApprovalSchema = z.object({
  approve: z.boolean().describe('Áp dụng diff này vào source?'),
})

const digest = (text: string) => createHash('sha256').update(text).digest('hex')

export function registerProposeA11yPatch(server: McpServer, root: string): void {
  server.registerTool(
    'propose_a11y_patch',
    {
      title: 'Propose a11y patch',
      description:
        'Sinh unified diff sửa lỗi a11y trong .tsx/.jsx từ kết quả audit_wcag_route hoặc từ một file: thêm aria-label, ' +
        'thêm label cho ô nhập, đổi <div onClick> thành <button>. Mặc định chỉ trả diff. ' +
        'Muốn ghi file phải đặt apply: true và được người dùng đồng ý trên MCP client.',
      inputSchema: ProposeA11yPatchInputSchema,
      outputSchema: A11yPatchOutputSchema,
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    },
    async ({ apply, ...input }, ctx) => {
      try {
        const plan = await planA11yPatch(root, input)
        const reply = (applied: boolean, message: string) =>
          successResult(`propose_a11y_patch: ${message}`, toPatchOutput(plan, applied, message))

        if (plan.diff === '') return reply(false, 'Không có gì để sửa tự động.')
        if (!apply) return reply(false, 'Mới là đề xuất, chưa ghi file nào.')

        // Cổng duyệt nằm ở server: model tự đặt apply: true cũng không ghi được nếu người dùng chưa đồng ý.
        const answered = ctx.mcpReq.inputResponses?.approval !== undefined
        if (!answered) {
          return inputRequired({
            // Client gửi lại chuỗi này cùng câu trả lời → biết người dùng đã xem đúng diff nào.
            requestState: digest(plan.diff),
            inputRequests: {
              approval: inputRequired.elicit({ message: `Áp dụng patch a11y này?\n\n${plan.diff}`, requestedSchema: ApprovalSchema }),
            },
          })
        }
        if (acceptedContent(ctx.mcpReq.inputResponses, 'approval', ApprovalSchema)?.approve !== true) {
          return reply(false, 'Người dùng không duyệt, file giữ nguyên.')
        }
        if (ctx.mcpReq.requestState() !== digest(plan.diff)) {
          throw new AuditInputError('Source đã đổi trong lúc chờ duyệt, chưa ghi gì. Hãy đề xuất lại.')
        }
        await applyA11yPatch(root, plan)
        return reply(true, `Đã ghi ${plan.changes.length} file.`)
      } catch (error) {
        return errorResult(error, SERVER_NAME)
      }
    },
  )
}
