import type { CallToolResult, McpServer } from '@modelcontextprotocol/server'
import { chromium, type Page } from 'playwright'
import { z } from 'zod'
import { AuditInputError } from '../../../mcp-audit-server/src/lib/paths.js'
import { errorResult, successResult } from '../../../mcp-audit-server/src/tools/result.js'
import { captureA11yTree, INPUT_ROLES, type A11yNode } from '../lib/a11ySnapshot.js'
import { SERVER_NAME } from '../lib/serverName.js'

export const AuditWcagRouteInputSchema = z.object({
  url: z
    .url({ protocol: /^https?$/, error: 'url phải là địa chỉ http(s) đầy đủ, ví dụ http://localhost:5173/' })
    .describe('Route cần audit, ví dụ http://localhost:5173/ (dev server phải đang chạy)'),
})

export const WcagViolationSchema = z.object({
  rule: z.enum(['button-missing-name', 'input-missing-label', 'heading-level-skipped']),
  wcag: z.string().describe('Tiêu chí WCAG 2.2 liên quan'),
  role: z.string(),
  snippet: z.string().describe('Thẻ mở của phần tử lỗi'),
  message: z.string(),
})

export const AuditWcagRouteOutputSchema = z.object({
  violationCount: z.number().int().nonnegative(),
  violations: z.array(WcagViolationSchema),
})

export type WcagViolation = z.infer<typeof WcagViolationSchema>

const NAVIGATION_TIMEOUT_MS = 15_000
const SETTLE_TIMEOUT_MS = 5_000

function isFileInput(node: A11yNode): boolean {
  return /^<input\b[^>]*\btype="file"/i.test(node.snippet)
}

function inputProblem(node: A11yNode): string | null {
  // Ô chọn file có role button và luôn có tên "Choose File" do trình duyệt tự đặt → tên đó không phải label.
  if (isFileInput(node)) return node.nameSource === 'contents' ? 'Ô chọn file không có label.' : null
  if (!INPUT_ROLES.has(node.role)) return null
  if (node.name === '') return 'Ô nhập không có label.'
  if (node.nameSource === 'placeholder') return 'Ô nhập chỉ có placeholder, chữ này biến mất khi gõ nên không thay được label.'
  return null
}

/** Hàm thuần: accessibility tree → danh sách vi phạm, theo thứ tự đọc của trang. */
export function parseA11ySnapshot(nodes: readonly A11yNode[]): WcagViolation[] {
  const violations: WcagViolation[] = []
  let previousLevel: number | null = null

  for (const node of nodes) {
    const { role, snippet } = node

    const problem = inputProblem(node)
    if (problem) {
      violations.push({
        rule: 'input-missing-label',
        wcag: '1.3.1, 3.3.2, 4.1.2',
        role,
        snippet,
        message: `${problem} Thêm <label htmlFor> hoặc aria-label.`,
      })
    } else if (role === 'button' && node.name === '') {
      violations.push({
        rule: 'button-missing-name',
        wcag: '4.1.2',
        role,
        snippet,
        message: 'Nút không có tên truy cập được. Thêm chữ trong nút hoặc aria-label.',
      })
    }

    if (role === 'heading' && node.level !== null) {
      // Đi lên (h3 → h2) là đóng một mục, hợp lệ; chỉ đi xuống quá 1 cấp mới là nhảy cấp.
      if (previousLevel !== null && node.level > previousLevel + 1) {
        violations.push({
          rule: 'heading-level-skipped',
          wcag: '1.3.1, 2.4.6',
          role,
          snippet,
          message: `Heading nhảy từ h${previousLevel} xuống h${node.level}. Dùng h${previousLevel + 1}.`,
        })
      }
      previousLevel = node.level
    }
  }
  return violations
}

function firstLine(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).split('\n')[0] ?? ''
}

async function isBlank(page: Page): Promise<boolean> {
  if ((await page.locator('body').innerText()).trim() !== '') return false
  return (await page.locator('img, svg, canvas, video, iframe').count()) === 0
}

export async function auditWcagRoute(url: string): Promise<z.infer<typeof AuditWcagRouteOutputSchema>> {
  const browser = await chromium.launch({ headless: true }).catch((error: unknown) => {
    if (/Executable doesn't exist/.test(String(error))) {
      throw new AuditInputError('Chưa cài Chromium cho Playwright. Chạy: npx playwright install chromium')
    }
    throw error
  })
  try {
    const page = await browser.newPage()
    const pageErrors: string[] = []
    page.on('pageerror', (error) => pageErrors.push(firstLine(error)))
    const response = await page.goto(url, { waitUntil: 'load', timeout: NAVIGATION_TIMEOUT_MS }).catch((error: unknown) => {
      throw new AuditInputError(`Không mở được ${url}: ${firstLine(error)}`)
    })
    // Trang lỗi 404/500 thường không có vi phạm nào → báo lỗi thay vì trả "0 vi phạm" sai.
    if (response && !response.ok()) throw new AuditInputError(`${url} trả HTTP ${response.status()}, không audit trang lỗi`)
    // SPA render sau khi load; trang giữ kết nối mãi thì audit với những gì đã có.
    await page.waitForLoadState('networkidle', { timeout: SETTLE_TIMEOUT_MS }).catch(() => {})

    const nodes = await captureA11yTree(page)
    // App crash lúc render để lại trang trắng: không có gì để audit, khác với "không có vi phạm".
    if (nodes.length === 0 && (await isBlank(page))) {
      throw new AuditInputError(`${url} render ra trang trắng, không có gì để audit. Lỗi JS: ${pageErrors[0] ?? 'không có'}`)
    }
    const violations = parseA11ySnapshot(nodes)
    return { violationCount: violations.length, violations }
  } finally {
    await browser.close()
  }
}

export async function runAuditWcagRoute(input: z.input<typeof AuditWcagRouteInputSchema>): Promise<CallToolResult> {
  try {
    const parsed = AuditWcagRouteInputSchema.safeParse(input)
    if (!parsed.success) throw new AuditInputError(parsed.error.issues[0]?.message ?? 'url không hợp lệ')
    const { url } = parsed.data
    const report = await auditWcagRoute(url)
    return successResult(`audit_wcag_route: ${url} có ${report.violationCount} vi phạm.`, report)
  } catch (error) {
    return errorResult(error, SERVER_NAME)
  }
}

export function registerAuditWcagRoute(server: McpServer): void {
  server.registerTool(
    'audit_wcag_route',
    {
      title: 'Audit WCAG route',
      description:
        'Mở một route bằng Chromium headless, đọc accessibility tree thật sau khi render, báo nút không có tên, ' +
        'ô nhập thiếu label (kể cả chỉ có placeholder) và heading nhảy cấp. Chỉ đọc. Không xét nội dung trong iframe.',
      inputSchema: AuditWcagRouteInputSchema,
      outputSchema: AuditWcagRouteOutputSchema,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (input) => runAuditWcagRoute(input),
  )
}
