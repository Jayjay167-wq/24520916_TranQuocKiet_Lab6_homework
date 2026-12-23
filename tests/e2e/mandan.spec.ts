import { expect, test, type Page } from '@playwright/test'

/** Lỗi JS và console warning, trừ cảnh báo WebSocket của Pusher (chỉ có khi máy đặt VITE_PUSHER_KEY). */
function collectProblems(page: Page): string[] {
  const problems: string[] = []
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('console', (message) => {
    if (/WebSocket connection to 'wss:\/\/ws-[\w-]+\.pusher\.com/.test(message.text())) return
    if (message.type() === 'warning') problems.push(message.text())
  })
  return problems
}

const counter = (page: Page) => page.getByRole('status').filter({ hasText: 'trận thua liên tiếp' })
const standings = (page: Page) => page.getByRole('table', { name: /^Bảng xếp hạng/ })

test('bộ đếm 5 trận thua, bảng đánh dấu áp chót bằng chữ, không chỉ bằng màu', async ({ page }) => {
  const problems = collectProblems(page)
  await page.goto('/')
  await page.getByRole('tab', { name: 'Man Dan FC Tracker' }).click()

  await expect(counter(page)).toHaveText('5 trận thua liên tiếp')
  const recent = page.getByRole('list', { name: '5 trận gần nhất' }).getByRole('listitem')
  await expect(recent).toHaveCount(5)
  for (const match of await recent.all()) await expect(match).toHaveText(/^Thua /)

  // 1 hàng tiêu đề + 10 đội; áp chót là hàng thứ 9 và là đội đang theo dõi.
  const rows = standings(page).getByRole('row')
  await expect(rows).toHaveCount(11)
  await expect(rows.nth(9)).toHaveText(/^9Man Dan FCÁp chót/)
  await expect(rows.nth(9)).toHaveAttribute('aria-current', 'true')
  await expect(standings(page).getByText('Áp chót')).toHaveCount(1)
  await expect(page.getByText('Kém 3 điểm', { exact: true })).toBeVisible()

  // Bằng 21 điểm: Phố Núi hiệu số +2 phải đứng trên Cao Nguyên hiệu số −1.
  await expect(rows.nth(2)).toContainText('Phố Núi FC')
  await expect(rows.nth(3)).toContainText('Cao Nguyên FC')

  expect(problems).toEqual([])
})

test('bàn phím: đổi tab bằng mũi tên, mở phản ứng của fan, nút Back quay lại tab cũ', async ({ page }) => {
  const problems = collectProblems(page)
  await page.goto('/')
  const feedTab = page.getByRole('tab', { name: 'Evidence Feed' })
  const trackerTab = page.getByRole('tab', { name: 'Man Dan FC Tracker' })

  await feedTab.focus()
  await page.keyboard.press('ArrowRight')
  await expect(trackerTab).toBeFocused()
  await expect(trackerTab).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('tabpanel', { name: 'Man Dan FC Tracker' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Bằng chứng mới nhất' })).toBeHidden()

  const fans = page.getByRole('region', { name: 'Phản ứng của fan sau trận' })
  await fans.getByRole('button', { name: /^Xem story của / }).first().focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('figure')).toContainText('Mưa vẫn đi, thua vẫn đi.')
  await expect(fans.getByRole('button', { name: /\(đã xem\)$/ })).toHaveCount(1)

  await page.goBack()
  await expect(feedTab).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('region', { name: 'Bằng chứng mới nhất' })).toBeVisible()
  expect(problems).toEqual([])
})

// Pusher giả: test bắn event được mà không cần key. Dùng chung cho cả feed và tracker nên lọc theo tên event.
const FAKE_PUSHER = `
  const handlers = new Set()
  window.__pusherEmit = (event, payload) => handlers.forEach((h) => h.event === event && h.handler(payload))
  export default class Pusher {
    connection = { bind() {}, unbind() {} }
    subscribe() {
      const own = []
      return {
        bind: (event, handler) => { const h = { event, handler }; own.push(h); handlers.add(h) },
        unbind_all: () => own.forEach((h) => handlers.delete(h)),
      }
    }
    unsubscribe() {}
    disconnect() {}
  }
`

test('Pusher matchday: thua thì đếm lên, payload sai bị bỏ qua, hoà thì về 0; đổi tab không mất dữ liệu', async ({ page }) => {
  await page.route(/\/deps\/pusher-js\.js/, (route) =>
    route.fulfill({ contentType: 'text/javascript', body: FAKE_PUSHER }),
  )
  await page.route(/\/features\/mandan\/useMatchday\.ts/, async (route) => {
    const response = await route.fetch()
    const body = (await response.text())
      .replaceAll('import.meta.env.VITE_PUSHER_KEY', '"e2e-key"')
      .replaceAll('import.meta.env.VITE_PUSHER_CLUSTER', '"ap1"')
    await route.fulfill({ response, body })
  })
  await page.goto('/#mandan')
  await expect(counter(page)).toHaveText('5 trận thua liên tiếp')

  const table = ['Man Dan FC', 'Đội B', 'Đội C', 'Đội D', 'Đội E'].map((team, index) => ({
    team,
    played: 13,
    goalsFor: 9,
    goalsAgainst: 15,
    points: 12 + index,
  }))
  const emit = (match: object) =>
    page.evaluate(
      (payload) =>
        (window as unknown as { __pusherEmit: (event: string, payload: unknown) => void }).__pusherEmit('matchday', payload),
      { match: { opponent: 'Đội B', home: true, goalsFor: 0, goalsAgainst: 2, ...match }, table },
    )

  await emit({ _id: 'e2e-13', playedAt: '2026-12-27T12:00:00Z' })
  await expect(counter(page)).toHaveText('6 trận thua liên tiếp')
  await expect(standings(page).getByRole('row').nth(5)).toContainText('Man Dan FC')

  await emit({ _id: 'e2e-sai', playedAt: 'hôm qua' })
  await emit({ _id: 'e2e-13', playedAt: '2026-12-27T12:00:00Z' }) // Pusher gửi lặp
  await expect(counter(page)).toHaveText('6 trận thua liên tiếp')

  await page.getByRole('tab', { name: 'Evidence Feed' }).click()
  await emit({ _id: 'e2e-14', playedAt: '2027-01-03T12:00:00Z', goalsFor: 2 })
  await page.getByRole('tab', { name: 'Man Dan FC Tracker' }).click()
  await expect(counter(page)).toHaveText('0 trận thua liên tiếp')
})
