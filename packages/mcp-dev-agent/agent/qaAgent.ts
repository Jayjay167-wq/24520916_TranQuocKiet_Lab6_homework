import { isStepCount, tool, ToolLoopAgent, type LanguageModel, type ModelMessage, type ToolApprovalResponse } from 'ai'
import {
  A11yPatchInputSchema,
  applyA11yPatch,
  planA11yPatch,
  toPatchOutput,
  type A11yPatchOutput,
  type A11yPatchPlan,
} from '../src/lib/a11yPatch.js'
import { auditWcagRoute, AuditWcagRouteInputSchema } from '../src/tools/auditWcagRoute.js'
import { scanEnvSecrets, ScanEnvSecretsInputSchema } from '../src/tools/scanEnvSecrets.js'

/** Trần cứng cho cả phiên, kể cả các lượt chạy lại sau khi duyệt. */
export const MAX_AGENT_STEPS = 15

const INSTRUCTIONS = `Bạn là QA agent cho một web app React.
1. Gọi scan_env_secrets để tìm secret lộ và audit_wcag_route để tìm lỗi a11y trên trang.
2. Có lỗi a11y thì gọi propose_a11y_patch với violations lấy nguyên từ audit_wcag_route. Thêm label ngắn, cùng ngôn ngữ
   với giao diện, cho nút không có tên. Mỗi lượt chỉ gọi propose_a11y_patch MỘT lần.
3. <div onClick> không hiện trong accessibility tree: nếu biết file của trang thì gọi propose_a11y_patch với file đó.
4. Người dùng từ chối patch nào thì không đề xuất lại patch đó.
5. Secret viết cứng: KHÔNG tự sửa, báo người dùng chuyển vào env và thu hồi key.
6. Kết thúc bằng tóm tắt tiếng Việt: đã sửa gì, còn gì cần người làm.`

/**
 * 3 tool của agent, dùng chung lõi với MCP server.
 * approvedDiffs: diff người dùng đã xem và đồng ý, theo toolCallId. propose_a11y_patch chỉ ghi khi diff tính lại
 * đúng bằng diff đó, nên dù cấu hình toolApproval bị bỏ sót thì vẫn không có file nào bị ghi.
 */
export function createDevTools(root: string, approvedDiffs: ReadonlyMap<string, string>) {
  return {
    scan_env_secrets: tool({
      description: 'Tìm secret viết cứng, token ghi ra log và file .env chưa bị ignore (chỉ đọc).',
      inputSchema: ScanEnvSecretsInputSchema,
      execute: async ({ path, ignore }) => scanEnvSecrets(root, path, ignore),
    }),
    audit_wcag_route: tool({
      description: 'Mở route bằng Chromium, báo nút không tên, ô nhập thiếu label, heading nhảy cấp (chỉ đọc).',
      inputSchema: AuditWcagRouteInputSchema,
      execute: async ({ url }) => auditWcagRoute(url),
    }),
    propose_a11y_patch: tool({
      description: 'Sửa lỗi a11y trong source .tsx/.jsx. Người dùng xem diff và phải đồng ý thì file mới được ghi.',
      inputSchema: A11yPatchInputSchema,
      execute: async (input, { toolCallId }): Promise<A11yPatchOutput> => {
        const plan = await planA11yPatch(root, input)
        if (plan.diff === '') return toPatchOutput(plan, false, 'Không có gì để sửa tự động.')
        if (approvedDiffs.get(toolCallId) !== plan.diff) {
          return toPatchOutput(plan, false, 'Diff này chưa được người dùng duyệt, chưa ghi gì.')
        }
        await applyA11yPatch(root, plan)
        return toPatchOutput(plan, true, `Đã ghi ${plan.changes.length} file.`)
      },
    }),
  }
}

type CreateDevAgentOptions = {
  root: string
  model: LanguageModel
  approvedDiffs?: ReadonlyMap<string, string>
  maxSteps?: number
}

export function createDevAgent({ root, model, approvedDiffs = new Map(), maxSteps = MAX_AGENT_STEPS }: CreateDevAgentOptions) {
  return new ToolLoopAgent({
    model,
    instructions: INSTRUCTIONS,
    tools: createDevTools(root, approvedDiffs),
    // Đúng tên trên slide 20/31, là API của ai@7 (v6: stepCountIs và needsApproval trên từng tool).
    stopWhen: isStepCount(maxSteps),
    toolApproval: { propose_a11y_patch: 'user-approval' },
  })
}

export type ApprovalDecision = { approved: boolean; reason?: string }
/** Hỏi người dùng về một diff cụ thể. */
export type ApprovePatch = (plan: Pick<A11yPatchPlan, 'diff' | 'fixes' | 'unresolved'>) => Promise<ApprovalDecision>

export type DevAgentResult = {
  text: string
  stepsUsed: number
  stoppedBy: string
  approvals: Array<ApprovalDecision & { diff: string }>
}

type RunDevAgentOptions = {
  root: string
  model: LanguageModel
  prompt: string
  /** Không truyền thì mọi patch đều bị từ chối. */
  approve?: ApprovePatch
  maxSteps?: number
}

const DENY_ALL: ApprovePatch = async () => ({ approved: false, reason: 'Không có người duyệt' })

/**
 * generate → gặp tool-approval-request thì tính diff, hỏi người dùng → gửi tool-approval-response → generate tiếp.
 * Tổng số bước của mọi lượt ≤ maxSteps.
 */
export async function runDevAgent({
  root,
  model,
  prompt,
  approve = DENY_ALL,
  maxSteps = MAX_AGENT_STEPS,
}: RunDevAgentOptions): Promise<DevAgentResult> {
  const messages: ModelMessage[] = [{ role: 'user', content: prompt }]
  const approvedDiffs = new Map<string, string>()
  const approvals: DevAgentResult['approvals'] = []
  let stepsUsed = 0

  async function decide(toolCallId: string, input: unknown, isFirst: boolean): Promise<ApprovalDecision> {
    // Patch thứ hai trong cùng lượt được tính trên source chưa có patch đầu → diff sẽ sai khi áp.
    if (!isFirst) return { approved: false, reason: 'Mỗi lượt chỉ đề xuất một patch, hãy gọi lại ở lượt sau.' }
    if (stepsUsed >= maxSteps) return { approved: false, reason: `Đã dùng hết ${maxSteps} bước` }
    try {
      const plan = await planA11yPatch(root, A11yPatchInputSchema.parse(input))
      if (plan.diff === '') return { approved: true } // không ghi gì, để tool trả lý do cho model
      const decision = await approve(plan)
      approvals.push({ ...decision, diff: plan.diff })
      if (decision.approved) approvedDiffs.set(toolCallId, plan.diff)
      return decision
    } catch (error) {
      return { approved: false, reason: error instanceof Error ? error.message : String(error) }
    }
  }

  for (;;) {
    // Mỗi lượt chỉ được dùng phần ngân sách bước còn lại.
    const agent = createDevAgent({ root, model, approvedDiffs, maxSteps: maxSteps - stepsUsed })
    const result = await agent.generate({ messages })
    stepsUsed += result.steps.length
    messages.push(...result.responseMessages)

    const responses: ToolApprovalResponse[] = []
    for (const part of result.content) {
      if (part.type !== 'tool-approval-request' || part.isAutomatic) continue
      const { approved, reason } = await decide(part.toolCall.toolCallId, part.toolCall.input, responses.length === 0)
      responses.push({ type: 'tool-approval-response', approvalId: part.approvalId, approved, ...(reason ? { reason } : {}) })
    }

    if (responses.length === 0 || stepsUsed >= maxSteps) {
      // stoppedBy là optional trong type của ai@7 dù ToolLoopAgent luôn đặt giá trị.
      return { text: result.text, stepsUsed, stoppedBy: result.stoppedBy ?? 'unknown', approvals }
    }
    messages.push({ role: 'tool', content: responses })
  }
}

/** Model thật đọc từ env QA_AGENT_MODEL (chuỗi "provider/model" qua AI Gateway). */
export function resolveModelFromEnv(env: NodeJS.ProcessEnv = process.env): LanguageModel {
  const model = env.QA_AGENT_MODEL?.trim()
  if (!model || model === 'mock') {
    throw new Error('Chưa đặt QA_AGENT_MODEL và AI_GATEWAY_API_KEY trong packages/mcp-dev-agent/.env. Muốn chạy thử thì dùng agent:mock.')
  }
  return model
}
