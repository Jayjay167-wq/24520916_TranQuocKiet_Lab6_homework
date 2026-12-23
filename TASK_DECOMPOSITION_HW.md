# TASK_DECOMPOSITION — Lab 6 Homework (HW1 → HW3)

MSSV: 24520916 · Repo: `24520916_TranQuocKiet_Lab6_homework` (copy code từ Lab6_EX rồi làm tiếp)
Stack: React 19 + Vite + TypeScript strict + Zod · Express 5 + Mongoose 8 · Firebase v10 · Pusher · Cloudinary signed upload · MCP server · AI SDK ToolLoopAgent · Playwright · Vitest · Sentry · GitHub Actions

Quy ước: mỗi task = 1 commit (`feat(hwN-tM): ...`). Trước mỗi commit `git status --short`, chỉ add file của task, không `git add -A`. Lỗi AI → `AI_FAILURE_AUDIT.md` (ngày, prompt, đoạn code sai, nguyên nhân, commit hash sửa).
Code contract: HW1 → slide 30 · HW2 → slide 31 · HW3 → slide 32.

| ID | Task | Output (file) | Done khi |
|---|---|---|---|
| **HW0** | Tạo repo HW từ Lab6_EX (bỏ `.git`, `node_modules`, `.env*`, pdf, screenshot), `git init`, push | root | Commit đầu sạch secret, CI chạy được |
| **HW1 — #JusticeForHimassTanVuu Media Social Platform (slide 19, 30)** ||||
| HW1-T1 | Backend theo contract: Post schema `timestamps: true`, index `{ createdAt: 1 }` + compound `{ authorUid: 1, createdAt: -1 }`; Zod cho mọi body/query; Express 5 async error handler; route ký trả `folder: 'evidence-feed'`, `ttl: 3600` | `apps/api/src/models/Post.ts`, `routes/media.ts`, `middleware/errorHandler.ts` | Mọi mutation không token → 401; body sai → 400; không unhandled rejection |
| HW1-T2 | Stories carousel (cuộn ngang, phím mũi tên, `aria-roledescription`), `EvidencePostCard` theo contract: `<img loading="lazy" alt>`, `<time dateTime>`, nút Verify `aria-pressed`, `key={_id}` | `apps/web/src/components/StoriesCarousel.tsx`, `EvidencePostCard.tsx` | 0 console warning; bàn phím dùng được hết |
| HW1-T3 | Upload: progress bar + **optimistic update** (card tạm hiện ngay, thay bằng bản server, lỗi thì rollback); Pusher delta dedupe với id tạm; multer ≥ 2.3 `fileFilter` đồng bộ | `apps/web/src/components/MediaUpload.tsx`, `hooks/useSocialFeed.ts`, `apps/api/src/middleware/upload.ts` | Đăng ảnh → card hiện trước khi upload xong, không bị nhân đôi khi Pusher bắn về |
| HW1-T4 | Kiểm "zero legacy debt": script quét `gridfs`, `herokuapp`, `ReactDOM.render`; test supertest 401 cho mọi mutation; e2e feed (Stories + post card) | `scripts/check-legacy.mjs`, `apps/api/src/**/*.test.ts`, `tests/e2e/feed.spec.ts` | Script sạch; test + e2e pass |
| **HW2 — Custom Web-Dev MCP Server & QA Agent (slide 20, 31)** ||||
| HW2-T1 | Package `packages/mcp-dev-agent`: tool `scan_env_secrets` (`readOnlyHint: true`), quét regex + AST đơn giản key lộ, token, `.env` chưa ignore; stdio, log chỉ ra stderr | `packages/mcp-dev-agent/src/server.ts`, `tools/scanEnvSecrets.ts` | Bắt được key giả trong fixture; stdout chỉ JSON-RPC |
| HW2-T2 | Tool `audit_wcag_route`: Playwright headless mở URL, lấy accessibility tree, báo nút thiếu nhãn / input thiếu label / heading nhảy cấp; trả `structuredContent { violationCount, violations }` | `tools/auditWcagRoute.ts` | Chạy lên trang fixture có lỗi → đếm đúng số vi phạm |
| HW2-T3 | Tool `propose_a11y_patch` (`readOnlyHint: false`) sinh unified diff; ToolLoopAgent giới hạn 15 bước, tool này bắt buộc người duyệt; (tuỳ chọn) Streamable HTTP kiểm Origin 127.0.0.1 | `tools/proposeA11yPatch.ts`, `agent/qaAgent.ts` | Không duyệt → file không đổi; agent dừng ≤ 15 bước |
| HW2-T4 | `AGENTS.md` cập nhật 3 tool + chính sách; test Vitest (fixture, approval gate); hướng dẫn MCP Inspector | `AGENTS.md`, `packages/mcp-dev-agent/test/*`, `docs/mcp-inspector.md` | Test pass; Inspector gọi được 3 tool |
| **HW3 — Man Dan FC Streak Tracker, CI/CD & Observability (slide 21, 32)** ||||
| HW3-T1 | Hàm thuần: `computeLosingStreak(matches)`, `standingsDelta(table, team)` (khoảng cách tới vị trí áp chót / an toàn); Vitest các case biên (hoà cắt chuỗi, chưa đá trận nào, bằng điểm xét hiệu số) | `apps/web/src/features/mandan/streak.ts` + `.test.ts` | ≥ 10 test edge pass |
| HW3-T2 | Trang/tab "Man Dan FC Tracker": bộ đếm chuỗi thua, bảng xếp hạng làm nổi bật vị trí áp chót, stories phản ứng fan sau trận; dữ liệu mock + cập nhật realtime (Pusher) | `apps/web/src/features/mandan/*` | Lighthouse a11y ≥ 95; e2e kiểm bộ đếm |
| HW3-T3 | Sentry `@sentry/react` + `browserTracingIntegration()`, đo LCP / INP / CLS (`web-vitals`) gửi lên Sentry; không có DSN thì tắt êm; CI chạy trên `push` + `pull_request` có `playwright install --with-deps` | `apps/web/src/lib/observability.ts`, `.github/workflows/ci.yml` | CI xanh; Sentry nhận event test |
| HW3-T4 | Deploy (web Vercel, API Render), README kiến trúc + link live, `.env.example` đủ key, chốt `AI_FAILURE_AUDIT.md` (ngày, prompt, code sai, commit sửa) | `README.md`, `.env.example`, `AI_FAILURE_AUDIT.md` | Link live chạy; Lighthouse ≥ 95 |
