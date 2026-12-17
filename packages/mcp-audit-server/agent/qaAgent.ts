import {
  isStepCount,
  tool,
  ToolLoopAgent,
  type LanguageModel,
  type ModelMessage,
  type ToolApprovalResponse,
} from 'ai'
import { z } from 'zod'
import { scanEnvLeaks } from '../src/audits/envLeaks.js'
import { scanWcagButtons } from '../src/audits/wcagButtons.js'
import { applyPatchToFile, ApplyPatchInputSchema, type ApplyPatchInput } from './patch.js'

/** Trần cứng cho cả phiên, kể cả các lượt chạy lại sau khi duyệt. */
export const MAX_AGENT_STEPS = 15

const QA_INSTRUCTIONS = `Bạn là QA agent cho repo Lab 6 (React 19 + Express 5).
1. Gọi scanSecrets và auditWcag để tìm lỗi.
2. Với mỗi lỗi sửa được bằng code, đề xuất MỘT applyPatch nhỏ nhất (find phải là đoạn duy nhất trong file).
   - <div>/<span> có onClick → <button type="button"> giữ nguyên handler.
   - Button thiếu nhãn → thêm aria-label mô tả hành động.
   - Secret viết cứng → KHÔNG tự sửa; báo người dùng chuyển vào env và rotate key.
3. Không bao giờ sửa file .env. Nếu người dùng từ chối một patch thì không đề xuất lại patch đó.
4. Kết thúc bằng tóm tắt tiếng Việt: đã sửa gì, còn lỗi gì cần người làm.`

const PathInputSchema = z.object({
  path: z.string().default('.').describe('Thư mục cần quét, tương đối so với root'),
  ignore: z.array(z.string()).default([]).describe('Thư mục con bỏ qua'),
})

export function createQaTools(root: string) {
  return {
    scanSecrets: tool({
      description: 'Quét secret viết cứng, URL herokuapp và file .env chưa bị .gitignore chặn (chỉ đọc).',
      inputSchema: PathInputSchema,
      execute: async ({ path, ignore }) => scanEnvLeaks(root, path, ignore),
    }),
    auditWcag: tool({
      description: 'Tìm <div>/<span> có onClick và <button> thiếu tên truy cập được (chỉ đọc).',
      inputSchema: PathInputSchema,
      execute: async ({ path, ignore }) => scanWcagButtons(root, path, ignore),
    }),
    applyPatch: tool({
      description: 'Sửa một file bằng cách thay đúng một đoạn find → replace. Chỉ chạy sau khi người dùng duyệt.',
      inputSchema: ApplyPatchInputSchema,
      execute: async (input) => applyPatchToFile(root, input),
    }),
  }
}

type CreateQaAgentOptions = {
  root: string
  model: LanguageModel
  maxSteps?: number
}

export function createQaAgent({ root, model, maxSteps = MAX_AGENT_STEPS }: CreateQaAgentOptions) {
  return new ToolLoopAgent({
    model,
    instructions: QA_INSTRUCTIONS,
    tools: createQaTools(root),
    // AI SDK 7: isStepCount (bản 6 tên là stepCountIs).
    stopWhen: isStepCount(maxSteps),
    // AI SDK 7: toolApproval ở cấp agent (bản 6 là needsApproval trên từng tool).
    // Đọc file thì chạy luôn; ghi file luôn phải chờ người dùng.
    toolApproval: {
      applyPatch: 'user-approval',
    },
  })
}

export type PatchApprovalRequest = {
  toolName: string
  input: ApplyPatchInput
}

export type ApprovalDecision = {
  approved: boolean
  reason?: string
}

export type QaRunResult = {
  text: string
  stepsUsed: number
  stoppedBy: string
  approvals: Array<PatchApprovalRequest & ApprovalDecision>
}

type RunQaAgentOptions = {
  root: string
  model: LanguageModel
  prompt: string
  /** Hỏi người dùng. Không có callback này thì mọi patch đều bị từ chối. */
  approve?: (request: PatchApprovalRequest) => Promise<ApprovalDecision>
  maxSteps?: number
}

const DENY_ALL = async (): Promise<ApprovalDecision> => ({ approved: false, reason: 'Không có người duyệt' })

/**
 * Vòng chạy có duyệt: generate → gặp tool-approval-request thì hỏi người dùng →
 * gửi tool-approval-response → generate tiếp. Tổng số bước của mọi lượt ≤ maxSteps.
 */
export async function runQaAgent({
  root,
  model,
  prompt,
  approve = DENY_ALL,
  maxSteps = MAX_AGENT_STEPS,
}: RunQaAgentOptions): Promise<QaRunResult> {
  const messages: ModelMessage[] = [{ role: 'user', content: prompt }]
  const approvals: QaRunResult['approvals'] = []
  let stepsUsed = 0

  for (;;) {
    // Mỗi lượt chỉ được dùng phần ngân sách bước còn lại.
    const agent = createQaAgent({ root, model, maxSteps: maxSteps - stepsUsed })
    const result = await agent.generate({ messages })
    stepsUsed += result.steps.length
    messages.push(...result.responseMessages)

    const responses: ToolApprovalResponse[] = []
    for (const part of result.content) {
      if (part.type !== 'tool-approval-request' || part.isAutomatic) continue

      const request: PatchApprovalRequest = {
        toolName: part.toolCall.toolName,
        input: ApplyPatchInputSchema.parse(part.toolCall.input),
      }
      const decision =
        stepsUsed >= maxSteps
          ? { approved: false, reason: `Đã dùng hết ${maxSteps} bước` }
          : await approve(request)

      approvals.push({ ...request, ...decision })
      responses.push({
        type: 'tool-approval-response',
        approvalId: part.approvalId,
        approved: decision.approved,
        ...(decision.reason ? { reason: decision.reason } : {}),
      })
    }

    if (responses.length === 0 || stepsUsed >= maxSteps) {
      return { text: result.text, stepsUsed, stoppedBy: result.stoppedBy ?? (stepsUsed >= maxSteps ? 'step-limit' : 'finished'), approvals }
    }
    messages.push({ role: 'tool', content: responses })
  }
}

/** Model thật đọc từ env QA_AGENT_MODEL (chuỗi "provider/model" qua AI Gateway). */
export function resolveModelFromEnv(env: NodeJS.ProcessEnv = process.env): LanguageModel {
  const model = env.QA_AGENT_MODEL?.trim()
  if (!model || model === 'mock') {
    throw new Error(
      'Chưa cấu hình QA_AGENT_MODEL (ví dụ anthropic/claude-sonnet-5.5 + AI_GATEWAY_API_KEY) trong packages/mcp-audit-server/.env, hoặc chạy với --mock.',
    )
  }
  return model
}
