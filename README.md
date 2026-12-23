# Evidence Feed + Man Dan FC Tracker (Lab 6)

MSSV 24520916 · Mạng xã hội bằng chứng #JusticeForHimassTanVuu, bảng theo dõi chuỗi thua Man Dan FC, và hai MCP server cho QA.

| Bản chạy thật | Link |
|---|---|
| Web (Vercel) | https://lab6-evidence-web-24520916.vercel.app |
| Tracker | https://lab6-evidence-web-24520916.vercel.app/#mandan |
| API (Render) | https://lab6-evidence-api-24520916.onrender.com/api/health (gói free, lần mở đầu có thể chậm khoảng 1 phút) |
| CI (GitHub Actions) | https://github.com/Jayjay167-wq/24520916_TranQuocKiet_Lab6_homework/actions/workflows/ci.yml |
| Lighthouse a11y | Feed 100, tracker 100 (đo trên bản build) |

## Kiến trúc

```text
                        ┌───────────────────────────────┐
                        │  Trình duyệt: apps/web        │
                        │  React 19 + Vite (Vercel)     │
                        └──┬─────┬───────┬────────┬─────┘
          đăng nhập        │     │       │        │ lỗi JS, LCP / INP / CLS
   ┌───────────────────────┘     │       │        └──────────────► Sentry
   ▼                             │       │
Firebase Auth                    │       │ upload ảnh trực tiếp, kèm chữ ký
   ▲                             │       └───────────────────────► Cloudinary
   │ kiểm ID token               │ Bearer token                        ▲
   │                             ▼                                     │
   │                  ┌─────────────────────┐   ký upload, avatar      │
   └──────────────────┤ apps/api            ├──────────────────────────┘
                      │ Express 5 (Render)  │
                      └───┬─────────────▲───┘
                 ghi bài  │             │ change stream: có bài mới
                          ▼             │
                      ┌─────────────────┴───┐
                      │ MongoDB Atlas       │
                      └─────────────────────┘

apps/api ── posts/inserted ──► Pusher ──► feed
Pusher (Debug Console) ── mandan/matchday ──► tracker
```

- Ảnh không đi qua API: API chỉ ký, trình duyệt tải thẳng lên Cloudinary.
- Bài mới hiện ngay bằng card tạm, rồi thay bằng bản server. Pusher bắn về thì khử trùng theo `_id`.
- Feed mở ra bằng dữ liệu mẫu trong code, bài mới tới qua Pusher. Tracker cũng dùng dữ liệu mẫu, giải đấu là hư cấu.

```text
apps/web/                     React SPA; tracker ở src/features/mandan, Sentry ở src/lib/observability.ts
apps/api/                     Express API
packages/mcp-audit-server/    MCP server 2 tool + QA agent
packages/mcp-dev-agent/       MCP server 3 tool + dev agent có cổng duyệt (docs/mcp-inspector.md)
tests/e2e/                    Playwright
AGENTS.md                     Quy ước cho AI agent
AI_FAILURE_AUDIT.md           Nhật ký lỗi do AI gây ra
```

## Chạy local

Cần Node 24.12 trở lên.

```powershell
npm install
npx playwright install
Copy-Item apps/web/.env.example apps/web/.env.local
Copy-Item apps/api/.env.example apps/api/.env
```

Điền hai file env theo ghi chú bên trong, rồi chạy mỗi lệnh ở một cửa sổ:

```powershell
npm run dev -w apps/api
npm run dev -w apps/web
```

Web: http://localhost:5173, tracker: http://localhost:5173/#mandan. Không có env, web vẫn chạy được: đăng nhập, realtime và Sentry tự tắt. API thì bắt buộc đủ env và sẽ báo tên biến còn thiếu.

### Kiểm tra

```powershell
npm run verify
npx playwright test
```

`verify` gồm typecheck, lint, check:legacy và Vitest. CI chạy cùng các bước này trên mọi push và pull request.

Lighthouse, chạy trên bản build:

```powershell
npm run build -w apps/web
npm run preview -w apps/web
```

Ở cửa sổ khác:

```powershell
npx lighthouse "http://localhost:4173/#mandan" --only-categories=accessibility --view
```

### Thử realtime cho tracker

Cần `VITE_PUSHER_KEY` và `VITE_PUSHER_CLUSTER`. Mở tab tracker, vào Pusher Channels → app → **Debug Console** → gửi event với channel `mandan`, event `matchday`, data:

```json
{
  "match": { "_id": "v13", "opponent": "Cảng Bắc FC", "home": false, "playedAt": "2026-12-27T12:00:00Z", "goalsFor": 0, "goalsAgainst": 2 },
  "table": [
    { "team": "Sông Hồng FC", "played": 13, "goalsFor": 23, "goalsAgainst": 13, "points": 26 },
    { "team": "Cảng Bắc FC", "played": 13, "goalsFor": 22, "goalsAgainst": 19, "points": 22 },
    { "team": "Hải Đăng FC", "played": 13, "goalsFor": 18, "goalsAgainst": 21, "points": 15 },
    { "team": "Man Dan FC", "played": 13, "goalsFor": 9, "goalsAgainst": 15, "points": 12 },
    { "team": "Cầu Rồng FC", "played": 13, "goalsFor": 13, "goalsAgainst": 25, "points": 11 }
  ],
  "reactions": [{ "_id": "n1", "username": "lac.quan.fc", "mood": "hopeful", "text": "Sáu trận rồi, trận sau chắc chắn thắng!" }]
}
```

Bộ đếm lên 6, bảng và phản ứng của fan thay theo. Payload sai cấu trúc bị bỏ qua. Bảng trên rút gọn còn 5 đội cho dễ dán.

## Deploy

Hai bên cần URL của nhau, nên làm theo thứ tự: API → web → quay lại sửa `CORS_ORIGIN`.

### 1. API trên Render

New → Web Service → chọn repo.

| Mục | Giá trị |
|---|---|
| Root Directory | để trống (cần `package-lock.json` ở gốc) |
| Build Command | `npm ci --include=dev && npm run build -w apps/api` |
| Start Command | `node apps/api/dist/index.js` |
| Health Check Path | `/api/health` |

Đừng dùng `npm start`: script đó đọc file `.env`, trên Render không có file này nên sẽ dừng ngay.

Đặt env ở mục **Environment** của service, theo `apps/api/.env.example`, với các khác biệt:

- `NODE_VERSION`: `24`.
- `PORT`: không đặt, Render tự cấp.
- `CORS_ORIGIN`: tạm để `http://localhost:5173`, sửa lại ở bước 3.
- Biến có mặc định trong code (`CLOUDINARY_UPLOAD_FOLDER`): hoặc điền, hoặc không tạo. Đừng tạo rồi để trống.

**Service account Firebase:** không upload file JSON và không commit nó. Mở file JSON, chép `project_id`, `client_email`, `private_key` vào `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`. Riêng private key trên Render: dán **không có ngoặc kép** bao ngoài, giữ nguyên các `\n`.

**MongoDB Atlas:** Network Access phải cho phép IP đi ra của Render (xem ở mục Connect của service).

Mở `https://<api>.onrender.com/api/health`, phải thấy `{"ok":true}`. Gói free ngủ sau 15 phút không có request: lần mở đầu chậm, và trong lúc ngủ thì change stream không đẩy bài mới sang Pusher.

### 2. Web trên Vercel

Add New → Project → chọn repo.

| Mục | Giá trị |
|---|---|
| Root Directory | `apps/web` |
| Framework Preset | Vite |
| Build / Output | mặc định (`npm run build`, `dist`) |
| Include source files outside of the Root Directory | bật |

Đặt env ở **Settings → Environment Variables** theo `apps/web/.env.example`; `VITE_API_URL` là URL Render, không có `/` ở cuối. Vite ghi các biến này vào bundle lúc build, nên **đổi env xong phải Redeploy**. Không đặt biến nào của `apps/api` ở đây.

### 3. Nối hai bên

1. Render → `CORS_ORIGIN` = `https://<web>.vercel.app`, không có `/` ở cuối. Chỉ nhận một origin, nên link preview của Vercel sẽ bị API chặn CORS.
2. Firebase Console → Authentication → Settings → **Authorized domains** → thêm `<web>.vercel.app` (không có `https://`).
3. Mở web, đăng nhập, đăng một ảnh, rồi dán link vào bảng đầu file.

### Sentry

Tạo project nền tảng React, chép DSN vào `VITE_SENTRY_DSN` (Vercel, và `.env.local` nếu muốn thử ở máy). Gửi lỗi thử: mở web, dán vào Console của DevTools:

```js
setTimeout(() => { throw new Error('Sentry test HW3') })
```

- **Issues** có `Sentry test HW3`.
- **Traces**: tìm `web-vital LCP`, `web-vital INP`, `web-vital CLS`. Các số này gửi khi rời tab, nên bấm vài nút rồi chuyển sang tab khác trước khi tìm.

Code tắt thu thập cookie, header, body request và thông tin người dùng. Trình chặn quảng cáo có thể chặn request tới Sentry.
