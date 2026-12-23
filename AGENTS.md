# AGENTS.md: hướng dẫn cho AI agent làm việc trong repo Lab 6

MSSV 24520916 · Monorepo npm workspaces (`apps/*`, `packages/*`). File này là nguồn sự thật cho agent. Khi nó mâu thuẫn với slide hoặc tutorial, làm theo file này và code thật.

## Stack

| Phần | Công nghệ |
|---|---|
| `apps/web` | React 19 (`createRoot`), Vite 7, TypeScript strict, Zod v4, Firebase v10 **modular**, pusher-js, `@sentry/react` 11 + `web-vitals`, Vitest |
| `apps/api` | Express 5 (async handler không cần try/catch), TypeScript strict NodeNext, Mongoose 8 + change stream, firebase-admin, Pusher, multer ≥ 2.3 (memoryStorage), Vitest + supertest |
| Media | Cloudinary **signed direct upload**: client xin chữ ký ở `POST /api/v2/media/sign`, rồi upload thẳng bằng `XMLHttpRequest` + `FormData` native |
| `packages/mcp-audit-server` | MCP SDK v2 (`@modelcontextprotocol/server`, `registerTool`, `serveStdio`), tool `check_env_leaks` + `audit_wcag_buttons`; QA agent dùng AI SDK 7 (`ToolLoopAgent`, `isStepCount(15)`, `toolApproval`) |
| `packages/mcp-dev-agent` | Cùng SDK, 3 tool `scan_env_secrets`, `audit_wcag_route` (Chromium thật qua Playwright), `propose_a11y_patch`; dev agent AI SDK 7. Dùng lại code của `mcp-audit-server` bằng import tương đối |
| Chất lượng | ESLint 9 flat config (typescript-eslint, jsx-a11y, react-hooks), Playwright e2e, GitHub Actions |

## Cấu trúc

```text
README.md                     Kiến trúc, chạy local, deploy
apps/web/                     React SPA: tab feed, tab Man Dan FC Tracker (src/features/mandan)
apps/api/                     Express API: /api/v2/posts, /api/v2/media/sign, /api/v2/users/me/avatar
packages/mcp-audit-server/    MCP server (src/), QA agent (agent/), fixture cố ý sai (fixtures/), test/
packages/mcp-dev-agent/       MCP server 3 tool (src/), dev agent (agent/), fixture cố ý sai (fixtures/), test/
tests/e2e/                    Playwright
scripts/check-bundle-secrets.mjs
docs/playwright-snapshot.md   Kết quả snapshot a11y trang feed
docs/mcp-inspector.md         Gọi 3 tool của mcp-dev-agent bằng MCP Inspector
AI_FAILURE_AUDIT.md           Nhật ký lỗi AI (bắt buộc cập nhật)
```

## Lệnh verify (chạy hết trước khi báo "xong")

```powershell
npm ci
npx playwright install chromium   # test của mcp-dev-agent và e2e
npm run typecheck          # tsc --noEmit cho cả 4 workspace
npm run lint               # ESLint: a11y + pattern cấm bên dưới
npm run check:legacy       # không còn GridFS, URL Heroku, API render cũ của React
npm test                   # Vitest: web, api (supertest), 2 package MCP (agent chạy mock model, cần Chromium)
npm run test:e2e           # Playwright: mở feed, stories + post card bằng bàn phím, optimistic upload, tracker, Sentry (DSN giả)
npm run build -w apps/web
npm run check:secrets      # bundle web không chứa secret của server
```

Chỉ sửa `mcp-dev-agent` thì vòng nhanh là:

```powershell
npm run typecheck -w packages/mcp-dev-agent
npm test -w packages/mcp-dev-agent
npm run agent:mock -w packages/mcp-dev-agent
```

`npm run verify` chạy gộp typecheck, lint, check:legacy và test. CI (`.github/workflows/ci.yml`) chạy trên mọi push và pull request, đúng thứ tự typecheck → lint → check:legacy → vitest → playwright.

Audit nhanh bằng MCP: `npm run build -w packages/mcp-audit-server`, rồi `npx @modelcontextprotocol/inspector node packages/mcp-audit-server/dist/src/index.js` từ gốc repo. Khi quét cả repo, truyền `ignore: ["packages/mcp-audit-server/fixtures", "packages/mcp-dev-agent/fixtures"]`.

## Tool MCP và chính sách duyệt

`packages/mcp-dev-agent`, chạy qua stdio. Cách gọi từng tool: `docs/mcp-inspector.md`.

| Tool | Quyền | Làm gì | Agent được tự gọi? |
|---|---|---|---|
| `scan_env_secrets` | read-only (`readOnlyHint: true`) | Tìm secret viết cứng và `.env` chưa ignore, giá trị luôn bị che | Có |
| `audit_wcag_route` | read-only (`readOnlyHint: true`) | Mở route bằng Chromium, đọc accessibility tree sau khi render | Có |
| `propose_a11y_patch` | **mutating** (`readOnlyHint: false`) | Sinh unified diff sửa a11y cho `.tsx`/`.jsx`; ghi file khi được duyệt | **Không**, phải có người duyệt |

Chính sách duyệt:

- `propose_a11y_patch` mặc định chỉ trả diff. `apply: true` là *yêu cầu* ghi, không phải quyền ghi: server hỏi người dùng qua MCP elicitation, chỉ ghi khi nhận `approve: true`. Từ chối, đóng hộp thoại, hoặc client không hỏi được người dùng thì file giữ nguyên.
- Dev agent (AI SDK) có cổng riêng: `toolApproval: { propose_a11y_patch: 'user-approval' }`. Không truyền người duyệt là từ chối.
- Chỉ ghi đúng diff người dùng đã xem. Source đổi sau lúc xem diff thì tool báo lỗi, phải đề xuất lại.
- Agent không được tự trả lời yêu cầu duyệt, không ghi file bằng đường khác để né cổng này.
- `readOnlyHint` chỉ là gợi ý cho client, không phải cơ chế bảo vệ. Việc chặn ghi nằm trong code của tool.
- Mục `unresolved` (heading nhảy cấp, nút không đoán được nhãn, phần tử lồng nhau…) là việc của người. Không bịa nhãn.
- Server chỉ chạy stdio. Nếu sau này thêm Streamable HTTP thì phải bind `127.0.0.1` và từ chối Origin khác `127.0.0.1`.

Thêm fixture cố ý sai thì đặt trong `packages/*/fixtures/`: `check:legacy`, ESLint và test quét secret đã miễn sẵn thư mục này.

## Quy ước làm việc

- Mỗi task một commit `feat(<task-id>): <mô tả thật>`, ví dụ `feat(ex3-t1): ...`. Không commit hộ người dùng: giao patch vào `.patches/` kèm khối lệnh PowerShell.
- Trước mỗi `git add`, chạy `git status --short` và chỉ add đúng file của task. Không bao giờ `git add -A`.
- Thêm package thì chạy `npm install` và add kèm `package-lock.json`.
- Lỗi do AI sinh ra phải ghi vào `AI_FAILURE_AUDIT.md`, đủ: ngày, prompt, đoạn code sai, nguyên nhân, cách sửa (kèm cách đã verify), commit.

## Pattern cấm

| Cấm | Dùng thay | Ai chặn |
|---|---|---|
| `gridfs-stream`, `multer-gridfs-storage`, lưu file vào MongoDB | Cloudinary signed upload; server chỉ nhận ảnh nhỏ bằng `multer.memoryStorage()` + check magic bytes | ESLint `no-restricted-imports` |
| `ReactDOM.render` / `hydrate` | `createRoot` / `hydrateRoot` từ `react-dom/client` | ESLint `no-restricted-imports` + `no-restricted-syntax` |
| Firebase v8: `import firebase from 'firebase'`, `firebase/compat/*`, `firebase.auth()` | Modular v10: `initializeApp`, `getAuth`, `onAuthStateChanged` từ `firebase/app`, `firebase/auth` | ESLint `no-restricted-imports` |
| Secret viết cứng: API key, private key, Mongo URI có mật khẩu, biến `*SECRET`/`*PASSWORD`/`*TOKEN` gán chuỗi | Env server (`apps/api/.env`, đã ignore). Client chỉ nhận biến `VITE_*` công khai | MCP `check_env_leaks`, test "source thật không có secret", `npm run check:secrets` |
| URL cứng tới domain herokuapp (Heroku free đã ngừng) | `import.meta.env.VITE_API_URL` | ESLint `no-restricted-syntax` + `check_env_leaks` |
| `<div>`/`<span>` có `onClick`, `<button>` chỉ có icon mà không có nhãn | `<button type="button">` có text hoặc `aria-label`; toggle dùng `aria-pressed` | jsx-a11y, MCP `audit_wcag_buttons`, e2e |
| `throw` ở module level khi thiếu env phía client (làm trắng trang) | Validate bằng Zod, báo lỗi trong UI, tắt riêng tính năng đó | e2e chạy không có `.env.local` |
| `console.log` trong MCP server (stdout chỉ dành cho JSON-RPC) | `console.error` | `src/index.ts` chuyển log/info/debug sang stderr |

## Env

- Tên biến: nguồn sự thật là `apps/api/src/config/env.ts` (server) và `apps/web/src/vite-env.d.ts` (client), không phải slide hay hướng dẫn chat. Server dùng `CORS_ORIGIN` (không phải `CLIENT_ORIGIN`) và 3 biến Firebase Admin `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` (không đọc file service account JSON).
- Env thêm mới phải có trong `.env.example` tương ứng, để trống giá trị.
- `VITE_SENTRY_DSN` trống thì Sentry tắt hẳn. Đừng bỏ `traceLifecycle: 'static'` hay gọi `setMeasurement` ngoài span: Sentry sẽ im lặng bỏ số đo (AF-15).
- API chạy cổng 5000 (`PORT=5000`, `VITE_API_URL=http://localhost:5000`).
- Agent không đọc, không in và không sửa file `.env*`. Tool `applyPatch` của QA agent chặn cứng việc sửa các file này.

## QA agent

### mcp-audit-server

`npm run agent:mock -w packages/mcp-audit-server` chạy với model giả trên bản sao fixture. Bản thật cần `QA_AGENT_MODEL` + `AI_GATEWAY_API_KEY` trong `packages/mcp-audit-server/.env`.

- Tối đa 15 bước cho cả phiên, kể cả các lượt chạy lại sau khi duyệt.
- `applyPatch` luôn ở trạng thái `user-approval`: agent không ghi file nếu người dùng chưa trả lời `y`.

### mcp-dev-agent

`npm run agent:mock -w packages/mcp-dev-agent` chạy với model giả trên bản sao fixture trong thư mục tạm, không cần API key. Bản thật cần `QA_AGENT_MODEL` + `AI_GATEWAY_API_KEY` trong `packages/mcp-dev-agent/.env`, và web đang chạy:

```powershell
npm run agent -w packages/mcp-dev-agent -- --url http://localhost:5173/ --path apps/web/src
```

- `ToolLoopAgent` với 3 tool ở trên, `stopWhen: isStepCount(15)`. 15 bước tính cho cả phiên, kể cả các lượt chạy lại sau khi duyệt.
- Mỗi lượt chỉ đề xuất một patch.
