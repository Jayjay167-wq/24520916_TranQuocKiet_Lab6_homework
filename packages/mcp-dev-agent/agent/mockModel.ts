import { MockLanguageModelV4 } from 'ai/test'
import { z } from 'zod'
import { AuditWcagRouteOutputSchema } from '../src/tools/auditWcagRoute.js'

const USAGE = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
}

type ScriptedCall = { toolName: string; input: unknown }

function toolCalls(turn: number, calls: ScriptedCall[]) {
  return {
    content: calls.map(({ toolName, input }, index) => ({
      type: 'tool-call' as const,
      toolCallId: `mock-${turn}-${index}`,
      toolName,
      input: JSON.stringify(input),
    })),
    finishReason: { unified: 'tool-calls' as const, raw: undefined },
    usage: USAGE,
    warnings: [],
  }
}

const ToolResultPartSchema = z.object({ type: z.literal('tool-result'), toolName: z.string(), output: z.object({ value: z.unknown() }) })

/** Kết quả gần nhất của audit_wcag_route trong hội thoại, đọc như model thật. */
function lastViolations(prompt: ReadonlyArray<{ content: unknown }>) {
  const parts = prompt.flatMap(({ content }) => (Array.isArray(content) ? (content as unknown[]) : []))
  for (const part of parts.reverse()) {
    const result = ToolResultPartSchema.safeParse(part)
    if (result.success && result.data.toolName === 'audit_wcag_route') {
      return AuditWcagRouteOutputSchema.parse(result.data.output.value).violations
    }
  }
  throw new Error('Mock model: chưa có kết quả audit_wcag_route')
}

type MockOptions = {
  url: string
  /** File chứa <div onClick>, không thấy được từ accessibility tree. */
  file: string
}

/**
 * Model giả theo kịch bản, không gọi mạng, không cần API key:
 * quét + audit → patch từ violations → patch từ file → tóm tắt.
 */
export function createMockDevModel({ url, file }: MockOptions): MockLanguageModelV4 {
  let turn = 0
  return new MockLanguageModelV4({
    doGenerate: async ({ prompt }) => {
      turn += 1
      switch (turn) {
        case 1:
          return toolCalls(turn, [
            { toolName: 'scan_env_secrets', input: { path: '.' } },
            { toolName: 'audit_wcag_route', input: { url } },
          ])
        case 2: {
          const violations = lastViolations(prompt).map((violation) =>
            violation.rule === 'button-missing-name' ? { ...violation, label: 'Thích bài viết' } : violation,
          )
          return toolCalls(turn, [{ toolName: 'propose_a11y_patch', input: { violations } }])
        }
        case 3:
          return toolCalls(turn, [{ toolName: 'propose_a11y_patch', input: { file } }])
        default:
          return {
            content: [{ type: 'text' as const, text: 'Đã quét secret, audit trang và đề xuất patch. Các patch được duyệt đã ghi vào source.' }],
            finishReason: { unified: 'stop' as const, raw: undefined },
            usage: USAGE,
            warnings: [],
          }
      }
    },
  })
}

/** Lượt nào cũng gọi lại cùng một tool, để chứng minh trần số bước. */
export function createLoopingModel(call: ScriptedCall): MockLanguageModelV4 {
  let turn = 0
  return new MockLanguageModelV4({ doGenerate: async () => toolCalls(++turn, [call]) })
}
