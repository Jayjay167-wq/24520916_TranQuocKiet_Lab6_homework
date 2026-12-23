import { applyPatch } from 'diff'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDemoApp, type DemoApp } from '../agent/demoApp.js'
import { createLoopingModel, createMockDevModel } from '../agent/mockModel.js'
import { createDevAgent, createDevTools, MAX_AGENT_STEPS, runDevAgent, type ApprovePatch } from '../agent/qaAgent.js'
import { auditWcagRoute } from '../src/tools/auditWcagRoute.js'

const FILE = 'src/BrokenPost.tsx'
let app: DemoApp
let page: Awaited<ReturnType<DemoApp['serve']>>
let original = ''
const source = () => readFile(path.join(app.root, FILE), 'utf8')
const run = (approve?: ApprovePatch) =>
  runDevAgent({ root: app.root, model: createMockDevModel({ url: page.url, file: FILE }), prompt: 'Audit', ...(approve ? { approve } : {}) })

beforeEach(async () => {
  app = await createDemoApp()
  page = await app.serve()
  original = await source()
})
afterEach(async () => {
  await page.close()
  await app.cleanup()
})

describe('cổng duyệt của agent (ai@7 thật, model giả)', () => {
  it('duyệt cả hai patch → file bằng đúng kết quả áp 2 diff đã xem, build lại thì trang hết lỗi', async () => {
    expect((await auditWcagRoute(page.url)).violationCount).toBe(3)
    const approve = vi.fn<ApprovePatch>(async () => ({ approved: true }))
    const result = await run(approve)

    expect(approve).toHaveBeenCalledTimes(2)
    const expected = result.approvals.reduce<string | false>((text, { diff }) => text !== false && applyPatch(text, diff), original)
    expect(await source()).toBe(expected)
    expect(expected).not.toBe(original)

    const rebuilt = await app.serve()
    expect(await auditWcagRoute(rebuilt.url)).toEqual({ violationCount: 0, violations: [] })
    await rebuilt.close()
    expect(result.stoppedBy).toBe('model')
    expect(result.stepsUsed).toBeLessThanOrEqual(MAX_AGENT_STEPS)
  })

  it('từ chối → file không đổi', async () => {
    const result = await run(async () => ({ approved: false, reason: 'không đồng ý' }))
    expect(result.approvals.map(({ approved }) => approved)).toEqual([false, false])
    expect(await source()).toBe(original)
  })

  it('không có người duyệt → mặc định từ chối, file không đổi', async () => {
    await run()
    expect(await source()).toBe(original)
  })

  it('agent dừng ở yêu cầu duyệt, chưa chạy tool ghi', async () => {
    const model = createLoopingModel({ toolName: 'propose_a11y_patch', input: { file: FILE } })
    const result = await createDevAgent({ root: app.root, model }).generate({ prompt: 'Sửa' })

    expect(result.stoppedBy).toBe('approval')
    expect(result.content.filter(({ type }) => type === 'tool-approval-request')).toHaveLength(1)
    expect(await source()).toBe(original)
  })

  it('source đổi sau khi xem diff → không ghi diff chưa được xem', async () => {
    const edited = original.replace('className="more"', 'className="more big"')
    let asked = 0
    await run(async () => {
      asked += 1
      if (asked > 1) return { approved: false }
      await writeFile(path.join(app.root, FILE), edited) // người dùng sửa file rồi mới bấm đồng ý
      return { approved: true }
    })
    expect(asked).toBe(2)
    expect(await source()).toBe(edited)
  })

  it('bỏ qua hẳn toolApproval, gọi thẳng tool → vẫn không ghi', async () => {
    const execute = createDevTools(app.root, new Map()).propose_a11y_patch.execute
    const output = await execute?.({ file: FILE, path: '.' }, { toolCallId: 'x', messages: [], context: {} })
    expect(output).toMatchObject({ applied: false })
    expect(await source()).toBe(original)
  })
})

describe('trần 15 bước', () => {
  it('model lặp mãi tool chỉ đọc → dừng đúng ở 15', async () => {
    const model = createLoopingModel({ toolName: 'scan_env_secrets', input: {} })
    const result = await runDevAgent({ root: app.root, model, prompt: 'Quét' })
    expect(result.stepsUsed).toBe(MAX_AGENT_STEPS)
    expect(result.stoppedBy).toBe('stop-condition')
  })

  it('model lặp mãi yêu cầu duyệt → các lượt chạy lại cộng dồn, vẫn dừng ở 15', async () => {
    const approve = vi.fn<ApprovePatch>(async () => ({ approved: false }))
    const model = createLoopingModel({ toolName: 'propose_a11y_patch', input: { file: FILE } })
    const result = await runDevAgent({ root: app.root, model, prompt: 'Sửa', approve })

    expect(result.stepsUsed).toBe(MAX_AGENT_STEPS)
    expect(approve).toHaveBeenCalledTimes(MAX_AGENT_STEPS - 1) // bước cuối hết ngân sách nên không hỏi nữa
    expect(await source()).toBe(original)
  })
})
