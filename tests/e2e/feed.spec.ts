import { expect, test } from '@playwright/test'

test('mở feed: mọi nút có tên truy cập được, Like là toggle aria-pressed dùng được bằng bàn phím', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))

  await page.goto('/')

  await expect(page.getByRole('heading', { level: 1, name: 'Evidence Feed' })).toBeVisible()
  const feed = page.getByRole('region', { name: 'Bằng chứng mới nhất' })
  await expect(feed.getByRole('article').first()).toBeVisible()

  // 1. Không có nút nào thiếu tên (giống tiêu chí của Playwright MCP browser_snapshot).
  const buttons = await page.getByRole('button').all()
  expect(buttons.length).toBeGreaterThan(5)
  for (const button of buttons) {
    await expect(button).toHaveAccessibleName(/\S/)
  }
  const snapshot = await page.locator('body').ariaSnapshot()
  const unnamed = snapshot.split('\n').filter((line) => /^\s*- button(?! ")/.test(line))
  expect(unnamed, `Nút không có tên:\n${unnamed.join('\n')}`).toEqual([])

  // 2. Like là <button aria-pressed>, bật được bằng bàn phím.
  const like = feed.getByRole('button', { name: /^Thích bài của / }).first()
  await expect(like).toHaveAttribute('aria-pressed', 'false')
  await like.focus()
  await page.keyboard.press('Enter')
  await expect(like).toHaveAttribute('aria-pressed', 'true')

  // 3. Không có lỗi JS chưa bắt (ví dụ throw ở module level khi thiếu env).
  expect(pageErrors).toEqual([])
})

test('stories carousel: phím mũi tên / Home / End chuyển story, Tab chỉ dừng 1 lần trong carousel', async ({ page }) => {
  const warnings: string[] = []
  page.on('console', (message) => {
    // Bỏ qua cảnh báo WebSocket của Pusher: ở dev, StrictMode mount effect 2 lần nên socket đầu bị
    // đóng trước khi kết nối xong (cleanup đúng). Chỉ xuất hiện khi máy có VITE_PUSHER_KEY.
    const text = message.text()
    if (/WebSocket connection to 'wss:\/\/ws-[\w-]+\.pusher\.com/.test(text)) return
    if (message.type() === 'warning') warnings.push(text)
  })

  await page.goto('/')
  const carousel = page.locator('section[aria-roledescription="carousel"]')
  await expect(carousel).toBeVisible()

  const slides = carousel.locator('[aria-roledescription="slide"]')
  const count = await slides.count()
  expect(count).toBeGreaterThan(1)
  const stories = carousel.getByRole('button', { name: /^Xem story của / })
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label'))

  await stories.first().focus()
  const first = await focused()
  await page.keyboard.press('ArrowRight')
  expect(await focused()).toBe(await stories.nth(1).getAttribute('aria-label'))
  await page.keyboard.press('End')
  expect(await focused()).toBe(await stories.nth(count - 1).getAttribute('aria-label'))
  await page.keyboard.press('ArrowRight') // vòng về đầu
  expect(await focused()).toBe(first)
  await page.keyboard.press('ArrowLeft') // vòng về cuối
  expect(await focused()).toBe(await stories.nth(count - 1).getAttribute('aria-label'))
  await page.keyboard.press('Home')
  expect(await focused()).toBe(first)

  // Roving tabindex: đúng 1 story có tabindex=0 tại mọi thời điểm.
  await expect(carousel.locator('button.story[tabindex="0"]')).toHaveCount(1)

  // Nút "Story tiếp theo" giữ focus tại nút và báo story hiện tại.
  await carousel.getByRole('button', { name: 'Story tiếp theo' }).click()
  await expect(carousel.getByRole('status')).toHaveText(new RegExp(`^Story 2 / ${count}: `))

  expect(warnings).toEqual([])
})
