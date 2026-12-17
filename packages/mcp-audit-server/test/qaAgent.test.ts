import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMockQaModel, MOCK_PATCH } from '../agent/mockModel.js'
import { createQaAgent, MAX_AGENT_STEPS, runQaAgent, type ApprovalDecision } from '../agent/qaAgent.js'
import { copyFixture } from './helpers.js'

let root = ''
let cleanup: () => Promise<void> = async () => {}
let original = ''
const likeBadge = () => readFile(path.join(root, MOCK_PATCH.file), 'utf8')

beforeEach(async () => {
  ;({ root, cleanup } = await copyFixture())
  original = await likeBadge()
})
afterEach(() => cleanup())

describe('qaAgent (mock model, không cần API key)', () => {
  it('gặp applyPatch thì dừng chờ duyệt và CHƯA ghi file', async () => {
    const agent = createQaAgent({ root, model: createMockQaModel() })
    const result = await agent.generate({ prompt: 'Audit "." và sửa lỗi a11y' })

    const requests = result.content.filter((part) => part.type === 'tool-approval-request')
    expect(requests).toHaveLength(1)
    expect(result.stoppedBy).toBe('approval')
    expect(await likeBadge()).toBe(original)
  })

  it('người dùng duyệt → patch được ghi, tổng bước ≤ 15', async () => {
    const approve = vi.fn(async (): Promise<ApprovalDecision> => ({ approved: true }))
    const result = await runQaAgent({ root, model: createMockQaModel(), prompt: 'Audit', approve })

    expect(approve).toHaveBeenCalledTimes(1)
    expect(approve).toHaveBeenCalledWith({ toolName: 'applyPatch', input: MOCK_PATCH })
    expect(await likeBadge()).toContain(MOCK_PATCH.replace)
    expect(result.stepsUsed).toBeLessThanOrEqual(MAX_AGENT_STEPS)
  })

  it('người dùng từ chối → file giữ nguyên', async () => {
    const approve = vi.fn(async (): Promise<ApprovalDecision> => ({ approved: false, reason: 'không đồng ý' }))
    const result = await runQaAgent({ root, model: createMockQaModel(), prompt: 'Audit', approve })

    expect(result.approvals).toEqual([expect.objectContaining({ toolName: 'applyPatch', approved: false })])
    expect(await likeBadge()).toBe(original)
  })

  it('không truyền approve → mặc định từ chối, không ghi file', async () => {
    await runQaAgent({ root, model: createMockQaModel(), prompt: 'Audit' })
    expect(await likeBadge()).toBe(original)
  })

  it('model không chịu dừng → bị cắt đúng ở 15 bước', async () => {
    const approve = vi.fn(async (): Promise<ApprovalDecision> => ({ approved: true }))
    const result = await runQaAgent({ root, model: createMockQaModel('never-stops'), prompt: 'Audit', approve })

    expect(result.stepsUsed).toBe(MAX_AGENT_STEPS)
    expect(result.stoppedBy).toBe('stop-condition')
    expect(approve).not.toHaveBeenCalled()
  })
})
