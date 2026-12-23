import { expect, test, type Page, type Route } from '@playwright/test'

// Không chạm Firebase, API, Cloudinary hay Pusher thật: tất cả được giả bằng page.route,
// nên chạy giống nhau trên CI (không có .env.local) và trên máy có đủ key.

const SAVED_POST = {
  _id: '6759b2000000000000000abc',
  authorUid: 'uid-e2e',
  username: 'e2e.user',
  caption: 'Handcam e2e',
  mediaUrl: 'https://res.cloudinary.com/demo/image/upload/evidence-feed/e2e.png',
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
}
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }

const FAKE_AUTH = `
  const user = { uid: 'uid-e2e', displayName: 'e2e.user', email: 'e2e@example.com', getIdToken: async () => 'e2e-token' }
  export const auth = { currentUser: user }
  export const firebaseConfigError = null
  export class FirebaseConfigError extends Error {}
  export const loginWithEmail = async () => user
  export const registerWithEmail = async () => user
  export const logout = async () => {}
`
const FAKE_USE_AUTH_USER = `
  import { auth } from '/src/lib/firebase.ts'
  const state = { status: 'signed-in', user: auth.currentUser }
  export const useAuthUser = () => state
`
// StrictMode tạo 2 client, client đầu bị cleanup → chỉ client còn bind mới nhận event.
const FAKE_PUSHER = `
  const handlers = new Set()
  window.__pusherEmit = (payload) => handlers.forEach((handler) => handler(payload))
  export default class Pusher {
    connection = { bind() {}, unbind() {} }
    subscribe() {
      const own = []
      return {
        bind: (_event, handler) => { own.push(handler); handlers.add(handler) },
        unbind_all: () => own.forEach((handler) => handlers.delete(handler)),
      }
    }
    unsubscribe() {}
    disconnect() {}
  }
`

type Reply = { status: number; body: unknown }

/** Giữ response lại tới khi test gọi release() → quan sát được trạng thái "đang chạy". */
async function holdRoute(page: Page, url: string | RegExp) {
  let release: (reply: Reply) => void = () => {}
  const gate = new Promise<Reply>((resolve) => {
    release = resolve
  })
  let hits = 0
  await page.route(url, async (route: Route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    hits += 1
    const { status, body } = await gate
    // Request có thể đã bị trang hủy trong lúc chờ.
    await route.fulfill({ status, headers: CORS, json: body }).catch(() => {})
  })
  return { release, hits: () => hits }
}

async function openSignedInFeed(page: Page) {
  const js = (body: string) => ({ contentType: 'text/javascript', body })
  await page.route(/\/src\/lib\/firebase\.ts/, (route) => route.fulfill(js(FAKE_AUTH)))
  await page.route(/\/src\/hooks\/useAuthUser\.ts/, (route) => route.fulfill(js(FAKE_USE_AUTH_USER)))
  await page.route(/\/deps\/pusher-js\.js/, (route) => route.fulfill(js(FAKE_PUSHER)))
  await page.route(/\/src\/hooks\/useSocialFeed\.ts/, async (route) => {
    const response = await route.fetch()
    const body = (await response.text())
      .replaceAll('import.meta.env.VITE_PUSHER_KEY', '"e2e-key"')
      .replaceAll('import.meta.env.VITE_PUSHER_CLUSTER', '"ap1"')
    await route.fulfill({ response, body })
  })
  await page.route('https://res.cloudinary.com/**', (route) => route.fulfill({ contentType: 'image/png', body: PNG }))
  await page.route('**/api/v2/media/sign', (route) =>
    route.request().method() === 'OPTIONS'
      ? route.fulfill({ status: 204, headers: CORS })
      : route.fulfill({
          headers: CORS,
          json: { timestamp: 1, signature: 'a'.repeat(40), folder: 'evidence-feed', apiKey: 'k', cloudName: 'demo', ttl: 3600 },
        }),
  )
  const upload = await holdRoute(page, 'https://api.cloudinary.com/**')
  const save = await holdRoute(page, '**/api/v2/posts')

  await page.goto('/')
  const feed = page.getByRole('region', { name: 'Bằng chứng mới nhất' })
  await expect(feed.getByRole('article').first()).toBeVisible()
  return { feed, upload, save, before: await feed.getByRole('article').count() }
}

async function submitEvidence(page: Page) {
  await page.getByLabel('Mô tả').fill(SAVED_POST.caption)
  await page.getByLabel('Ảnh bằng chứng').setInputFiles({ name: 'e2e.png', mimeType: 'image/png', buffer: PNG })
  await page.getByRole('button', { name: 'Đăng', exact: true }).click()
}

const emitPusher = (page: Page) =>
  page.evaluate((payload) => (window as unknown as { __pusherEmit: (p: unknown) => void }).__pusherEmit(payload), SAVED_POST)

const UPLOADED: Reply = { status: 200, body: { secure_url: SAVED_POST.mediaUrl, public_id: 'e2e' } }

test('đăng ảnh: card tạm hiện trước khi upload xong, Pusher bắn sớm hay muộn cũng chỉ 1 card', async ({ page }) => {
  const { feed, upload, save, before } = await openSignedInFeed(page)
  const cards = feed.getByRole('article')
  const mine = cards.filter({ hasText: SAVED_POST.caption })
  await submitEvidence(page)

  // Upload chưa trả lời mà card đã ở đầu feed, ảnh lấy từ máy, có progress bar.
  await expect(cards).toHaveCount(before + 1)
  await expect(cards.first()).toContainText('Đang đăng…')
  await expect(cards.first().getByRole('img')).toHaveAttribute('src', /^blob:/)
  await expect(cards.first().getByRole('button', { name: /^Thích bài của / })).toBeDisabled()
  await expect(page.getByRole('progressbar', { name: 'Tiến độ tải ảnh lên' })).toHaveAttribute('aria-valuenow', /^\d+$/)
  expect(save.hits()).toBe(0)

  // Ảnh lên xong, bài đang lưu; Pusher tới TRƯỚC response của POST /posts.
  upload.release(UPLOADED)
  await expect.poll(save.hits).toBe(1)
  await emitPusher(page)
  await expect(mine).toHaveCount(1)
  await expect(cards.first()).toContainText('Đang đăng…')

  save.release({ status: 201, body: SAVED_POST })
  await expect(page.getByText('Đã đăng bằng chứng.')).toBeVisible()
  await expect(cards.first()).not.toContainText('Đang đăng…')
  await expect(cards.first().getByRole('img')).toHaveAttribute('src', SAVED_POST.mediaUrl)
  await expect(page.getByLabel('Mô tả')).toHaveValue('')

  // Pusher bắn lại lần nữa sau response.
  await emitPusher(page)
  await expect(mine).toHaveCount(1)
  await expect(cards).toHaveCount(before + 1)
})

test('lưu bài lỗi: gỡ card tạm, báo lỗi, giữ nội dung trong form', async ({ page }) => {
  const { feed, upload, save, before } = await openSignedInFeed(page)
  const cards = feed.getByRole('article')
  await submitEvidence(page)
  await expect(cards).toHaveCount(before + 1)

  upload.release(UPLOADED)
  save.release({ status: 500, body: { error: 'INTERNAL_ERROR', message: 'Lỗi máy chủ' } })

  await expect(page.getByRole('alert')).toHaveText('Đăng bài thất bại, đã gỡ bài tạm khỏi feed. Lỗi máy chủ')
  await expect(cards).toHaveCount(before)
  await expect(page.getByLabel('Mô tả')).toHaveValue(SAVED_POST.caption)
  await expect(page.getByRole('button', { name: 'Đăng', exact: true })).toBeEnabled()
})

test('hủy khi đang tải ảnh: gỡ card tạm, không tạo bài, không báo lỗi', async ({ page }) => {
  const { feed, upload, save, before } = await openSignedInFeed(page)
  await submitEvidence(page)
  await expect.poll(upload.hits).toBe(1)

  await page.getByRole('button', { name: 'Hủy tải lên' }).click()

  await expect(feed.getByRole('article')).toHaveCount(before)
  await expect(page.getByText('Đã hủy đăng, nội dung vẫn còn trong form.')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(save.hits()).toBe(0)
})
