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
