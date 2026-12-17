import { MockLanguageModelV4 } from 'ai/test'
import type { ApplyPatchInput } from './patch.js'

/** Patch mà model giả đề xuất: sửa <div onClick> trong fixture leaky-app thành <button>. */
export const MOCK_PATCH: ApplyPatchInput = {
  file: 'src/LikeBadge.tsx',
  find: '<div className="like-badge__icon" onClick={() => onLike()}>♥</div>',
  replace: '<button type="button" className="like-badge__icon" aria-label="Thích" onClick={() => onLike()}>♥</button>',
  reason: 'div có onClick không dùng được bằng bàn phím (WCAG 2.1.1) → đổi sang button có nhãn',
}

const USAGE = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
}

type ScriptedCall = { toolName: string; input: unknown }

function toolCalls(turn: number, calls: ScriptedCall[]) {
  return {
    content: calls.map((call, index) => ({
      type: 'tool-call' as const,
      toolCallId: `mock-${turn}-${index}`,
      toolName: call.toolName,
      input: JSON.stringify(call.input),
    })),
    finishReason: { unified: 'tool-calls' as const, raw: undefined },
    usage: USAGE,
    warnings: [],
  }
}

function finalText(text: string) {
  return {
    content: [{ type: 'text' as const, text }],
    finishReason: { unified: 'stop' as const, raw: undefined },
    usage: USAGE,
    warnings: [],
  }
}

export type MockScenario = 'fix-div-onclick' | 'never-stops'

/**
 * Model giả theo kịch bản, không gọi mạng, không cần API key.
 * - fix-div-onclick: lượt 1 gọi 2 tool quét → lượt 2 đề xuất applyPatch → lượt 3 tóm tắt.
 * - never-stops: lượt nào cũng gọi scanSecrets, để chứng minh trần 15 bước.
 */
export function createMockQaModel(scenario: MockScenario = 'fix-div-onclick'): MockLanguageModelV4 {
  let turn = 0
  return new MockLanguageModelV4({
    doGenerate: async () => {
      turn++
      if (scenario === 'never-stops') return toolCalls(turn, [{ toolName: 'scanSecrets', input: { path: '.' } }])
      if (turn === 1) {
        return toolCalls(turn, [
          { toolName: 'scanSecrets', input: { path: '.' } },
          { toolName: 'auditWcag', input: { path: '.' } },
        ])
      }
      if (turn === 2) return toolCalls(turn, [{ toolName: 'applyPatch', input: MOCK_PATCH }])
      return finalText('Đã quét xong. Secret viết cứng ở src/config.ts cần chuyển vào env và rotate key; lỗi div onClick đã xử lý theo quyết định của bạn.')
    },
  })
}
