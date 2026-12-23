# AGENTS.md: hướng dẫn cho AI agent làm việc trong repo Lab 6

MSSV 24520916 · Monorepo npm workspaces (`apps/*`, `packages/*`). File này là nguồn sự thật cho agent. Khi nó mâu thuẫn với slide hoặc tutorial, làm theo file này và code thật.

## Stack

| Phần | Công nghệ |
|---|---|
| `apps/web` | React 19 (`createRoot`), Vite 7, TypeScript strict, Zod v4, Firebase v10 **modular**, pusher-js, Vitest |
| `apps/api` | Express 5 (async handler không cần try/catch), TypeScript strict NodeNext, Mongoose 8 + change stream, firebase-admin, Pusher, multer ≥ 2.3 (memoryStorage), Vitest + supertest |
| Media | Cloudinary **signed direct upload**: client xin chữ ký ở `POST /api/v2/media/sign`, rồi upload thẳng bằng `XMLHttpRequest` + `FormData` native |
| `packages/mcp-audit-server` | MCP SDK v2 (`@modelcontextprotocol/server`, `registerTool`, `serveStdio`), tool `check_env_leaks` + `audit_wcag_buttons`; QA agent dùng AI SDK 7 (`ToolLoopAgent`, `isStepCount(15)`, `toolApproval`) |
| Chất lượng | ESLint 9 flat config (typescript-eslint, jsx-a11y, react-hooks), Playwright e2e, GitHub Actions |

## Cấu trúc

```text
apps/web/                     React SPA (feed, auth dialog, media upload)
apps/api/                     Express API: /api/v2/posts, /api/v2/media/sign, /api/v2/users/me/avatar
packages/mcp-audit-server/    MCP server (src/), QA agent (agent/), fixture cố ý sai (fixtures/), test/
tests/e2e/                    Playwright
scripts/check-bundle-secrets.mjs
docs/playwright-snapshot.md   Kết quả snapshot a11y trang feed
AI_FAILURE_AUDIT.md           Nhật ký lỗi AI (bắt buộc cập nhật)
```

## Lệnh verify (chạy hết trước khi báo "xong")

```powershell
npm ci
npm run typecheck          # tsc --noEmit cho cả 3 workspace
npm run lint               # ESLint: a11y + pattern cấm bên dưới
npm run check:legacy       # không còn GridFS, URL Heroku, API render cũ của React
npm test                   # Vitest: web, api (supertest), mcp-audit-server (agent chạy mock model)
npm run test:e2e           # Playwright: mở feed, stories + post card bằng bàn phím, optimistic upload
npm run build -w apps/web
npm run check:secrets      # bundle web không chứa secret của server
```

`npm run verify` chạy gộp typecheck, lint, check:legacy và test. CI (`.github/workflows/ci.yml`) chạy đúng thứ tự typecheck → lint → check:legacy → vitest → playwright.

Audit nhanh bằng MCP: `npm run build -w packages/mcp-audit-server`, rồi `npx @modelcontextprotocol/inspector node packages/mcp-audit-server/dist/src/index.js` từ gốc repo. Khi quét cả repo, truyền `ignore: ["packages/mcp-audit-server/fixtures", "packages/mcp-dev-agent/fixtures"]`.

## Quy ước làm việc

- Mỗi task một commit `feat(<task-id>): <mô tả thật>`, ví dụ `feat(ex3-t1): ...`. Không commit hộ người dùng: giao patch vào `.patches/` kèm khối lệnh PowerShell.
- Trước mỗi `git add`, chạy `git status --short` và chỉ add đúng file của task. Không bao giờ `git add -A`.
- Thêm package thì chạy `npm install` và add kèm `package-lock.json`.
- Lỗi do AI sinh ra phải ghi vào `AI_FAILURE_AUDIT.md`, đủ 4 phần: prompt, output sai, root cause, fix đã verify.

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
- API chạy cổng 5000 (`PORT=5000`, `VITE_API_URL=http://localhost:5000`).
- Agent không đọc, không in và không sửa file `.env*`. Tool `applyPatch` của QA agent chặn cứng việc sửa các file này.

## QA agent

`npm run agent:mock -w packages/mcp-audit-server` chạy với model giả trên bản sao fixture. Bản thật cần `QA_AGENT_MODEL` + `AI_GATEWAY_API_KEY` trong `packages/mcp-audit-server/.env`.

- Tối đa 15 bước cho cả phiên, kể cả các lượt chạy lại sau khi duyệt.
- `applyPatch` luôn ở trạng thái `user-approval`: agent không ghi file nếu người dùng chưa trả lời `y`.
