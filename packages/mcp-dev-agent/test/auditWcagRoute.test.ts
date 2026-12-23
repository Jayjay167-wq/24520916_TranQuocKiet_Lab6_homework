import { readFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { A11yNode } from '../src/lib/a11ySnapshot.js'
import { AuditWcagRouteOutputSchema, parseA11ySnapshot, runAuditWcagRoute } from '../src/tools/auditWcagRoute.js'
import { PACKAGE_ROOT } from './helpers.js'

let server: Server
let baseUrl = ''

beforeAll(async () => {
  server = createServer((req, res) => {
    readFile(path.join(PACKAGE_ROOT, 'fixtures/wcag', path.basename(req.url ?? ''))).then(
      (html) => res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html),
      () => res.writeHead(404).end('not found'),
    )
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => new Promise((resolve) => server.close(resolve)))

describe('audit_wcag_route trên Chromium thật', () => {
  it('broken.html: đếm đúng 7 vi phạm, đúng loại, đúng phần tử, đúng thứ tự', async () => {
    const result = await runAuditWcagRoute({ url: `${baseUrl}/broken.html` })
    const report = AuditWcagRouteOutputSchema.parse(result.structuredContent)

    expect(report.violations.map(({ rule, snippet }) => [/id="(v\d)"/.exec(snippet)?.[1], rule])).toEqual([
      ['v1', 'button-missing-name'],
      ['v2', 'heading-level-skipped'],
      ['v3', 'input-missing-label'],
      ['v4', 'input-missing-label'],
      ['v5', 'input-missing-label'],
      ['v6', 'input-missing-label'],
      ['v7', 'button-missing-name'],
    ])
    expect(report.violationCount).toBe(7)
    expect(Object.keys(result.structuredContent ?? {})).toEqual(['violationCount', 'violations'])
  })

  it('clean.html: 0 vi phạm', async () => {
    const result = await runAuditWcagRoute({ url: `${baseUrl}/clean.html` })
    expect(result.structuredContent).toEqual({ violationCount: 0, violations: [] })
  })

  it('trang 404 → isError, không trả "0 vi phạm" sai', async () => {
    const result = await runAuditWcagRoute({ url: `${baseUrl}/khong-co.html` })
    expect(result.isError).toBe(true)
    expect(result.structuredContent).toBeUndefined()
    expect(result.content).toEqual([{ type: 'text', text: expect.stringContaining('HTTP 404') }])
  })

  it('app crash lúc render → isError kèm lỗi JS, không trả "0 vi phạm" sai', async () => {
    const result = await runAuditWcagRoute({ url: `${baseUrl}/crash.html` })
    expect(result.isError).toBe(true)
    expect(result.structuredContent).toBeUndefined()
    expect(result.content).toEqual([{ type: 'text', text: expect.stringMatching(/trang trắng.*React is not defined/) }])
  })

  it('trang chỉ có chữ, không có nút hay ô nhập → vẫn là 0 vi phạm', async () => {
    const result = await runAuditWcagRoute({ url: `${baseUrl}/text-only.html` })
    expect(result.structuredContent).toEqual({ violationCount: 0, violations: [] })
  })

  it('server không chạy → isError', async () => {
    const result = await runAuditWcagRoute({ url: 'http://127.0.0.1:1/' })
    expect(result.isError).toBe(true)
  })
})

describe('kiểm input', () => {
  it.each(['file:///etc/passwd', 'javascript:alert(1)', 'localhost:5173', ''])('từ chối url %j', async (url) => {
    const result = await runAuditWcagRoute({ url })
    expect(result.isError).toBe(true)
    expect(result.content).toEqual([{ type: 'text', text: expect.stringContaining('http(s)') }])
  })
})

describe('parseA11ySnapshot', () => {
  const heading = (level: number): A11yNode => ({ role: 'heading', name: 'x', nameSource: 'contents', level, snippet: `<h${level}>` })

  it.each([
    [[1, 2, 3, 2, 3], 0],
    [[2, 3, 1, 2], 0],
    [[1, 3], 1],
    [[1, 2, 4, 6], 2],
    [[1, 3, 3], 1],
  ])('heading %j → %i chỗ nhảy cấp', (levels, expected) => {
    expect(parseA11ySnapshot(levels.map(heading))).toHaveLength(expected)
  })
})
