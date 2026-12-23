import { expect, test, type Page } from '@playwright/test'

type SentryItem = {
  type?: string
  transaction?: string
  measurements?: Record<string, { value: number; unit: string }>
  exception?: { values: Array<{ value: string }> }
}

/** Đặt DSN cho riêng trang này và giữ lại mọi thứ gửi về Sentry; không có gì ra Internet. */
async function openWithDsn(page: Page, dsn: string | undefined) {
  const items: SentryItem[] = []
  await page.route(/\.ingest\.sentry\.io\//, async (route) => {
    // Envelope là NDJSON: header, rồi từng cặp (header, payload).
    for (const line of (route.request().postData() ?? '').split('\n')) {
      if (line.startsWith('{')) items.push(JSON.parse(line) as SentryItem)
    }
    await route.fulfill({ json: {}, headers: { 'access-control-allow-origin': '*' } })
  })
  await page.route(/\/src\/lib\/observability\.ts/, async (route) => {
    const response = await route.fetch()
    const body = (await response.text()).replaceAll('import.meta.env.VITE_SENTRY_DSN', dsn ? JSON.stringify(dsn) : 'undefined')
    await route.fulfill({ response, body })
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  return items
}

const throwAsync = (page: Page) =>
  page.evaluate(() => {
    setTimeout(() => {
      throw new Error('Sentry test HW3')
    })
  })

test('có DSN: gửi lỗi JS và đủ LCP, INP, CLS với đúng đơn vị', async ({ page }) => {
  const items = await openWithDsn(page, 'https://e2e@o1.ingest.sentry.io/1')

  await throwAsync(page)
  await expect
    .poll(() => items.flatMap((item) => item.exception?.values.map(({ value }) => value) ?? []))
    .toContain('Sentry test HW3')

  // Chờ span pageload đóng, đúng tình huống mà setMeasurement gọi trần sẽ mất số.
  await expect.poll(() => items.filter(({ type }) => type === 'transaction').length, { timeout: 15_000 }).toBeGreaterThan(0)
  await page.getByRole('button', { name: /^Thích bài của / }).first().click()

  // Rời trang: LCP, INP, CLS được chốt lúc này.
  await page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 100)))
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
  })
  for (const [name, unit] of [['LCP', 'millisecond'], ['INP', 'millisecond'], ['CLS', 'none']] as const) {
    await expect
      .poll(() => items.find(({ transaction }) => transaction === `web-vital ${name}`)?.measurements?.[name])
      .toEqual({ value: expect.any(Number), unit })
  }
})

test('không có DSN: không gửi gì, app chạy bình thường', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  const requests: string[] = []
  page.on('request', (request) => requests.push(request.url()))

  const items = await openWithDsn(page, undefined)
  await throwAsync(page)
  await expect.poll(() => pageErrors).toEqual(['Sentry test HW3'])

  expect(items).toEqual([])
  expect(requests.filter((url) => new URL(url).hostname.endsWith('sentry.io'))).toEqual([])
})
