import { describe, expect, it } from 'vitest'
import { scanWcagButtons, WcagReportSchema } from '../src/audits/wcagButtons.js'
import { runAuditWcagButtons } from '../src/tools/auditWcagButtons.js'
import { FIXTURE_DIR, PACKAGE_ROOT, REPO_ROOT } from './helpers.js'

describe('audit_wcag_buttons trên fixture gài lỗi', () => {
  it('bắt đúng <div onClick> và button chỉ có icon aria-hidden', async () => {
    const report = await scanWcagButtons(PACKAGE_ROOT, FIXTURE_DIR)
    const brief = report.findings.map(({ rule, element, file, line }) => ({ rule, element, file, line }))

    expect(brief).toEqual([
      { rule: 'clickable-non-interactive', element: 'div', file: 'src/LikeBadge.tsx', line: 10 },
      { rule: 'button-missing-label', element: 'button', file: 'src/LikeBadge.tsx', line: 11 },
    ])
    expect(report.summary).toEqual({ clickableNonInteractive: 1, buttonMissingLabel: 1, total: 2 })
  })

  it('đọc được thẻ có `=>` trong onClick (không cắt thẻ ở dấu > của arrow function)', async () => {
    const report = await scanWcagButtons(PACKAGE_ROOT, FIXTURE_DIR)
    expect(report.findings[0]?.snippet).toContain('onClick={() => onLike()}')
  })

  it('structuredContent của tool khớp outputSchema', async () => {
    const result = await runAuditWcagButtons(PACKAGE_ROOT, { path: FIXTURE_DIR })

    expect(result.isError).toBeUndefined()
    expect(WcagReportSchema.safeParse(result.structuredContent).success).toBe(true)
  })

  it('thư mục không tồn tại → isError: true', async () => {
    const result = await runAuditWcagButtons(PACKAGE_ROOT, { path: 'khong-ton-tai' })
    expect(result.isError).toBe(true)
  })

  it('feed thật (apps/web/src) không còn div onClick hay nút thiếu nhãn', async () => {
    const report = await scanWcagButtons(REPO_ROOT, 'apps/web/src')

    expect(report.scannedFiles).toBeGreaterThan(0)
    expect(report.findings).toEqual([])
  })
})
