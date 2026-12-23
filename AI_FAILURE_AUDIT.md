# AI_FAILURE_AUDIT: nhật ký lỗi do AI gây ra (Lab 6)

Mỗi mục có đủ 4 phần: **Prompt** · **Output sai** · **Root cause** · **Fix đã verify**.

Trạng thái verify:
- ✅ đã chạy và có bằng chứng ghi kèm.
- ⏳ cần chạy trên máy thật trước khi commit (lúc viết mục đó, môi trường của AI không cài được package npm).

| # | Task | Tóm tắt | Trạng thái |
|---|---|---|---|
| AF-01 | EX3-T1 | MCP SDK: slide đúng (v2 có thật), mẫu v1 `server.tool()` thì sai | ✅ |
| AF-02 | EX3-T3 | AI SDK: `isStepCount`/`toolApproval` là tên thật của v7; gợi ý "dùng `stepCountIs`/`needsApproval`" là của v6 | ✅ |
| AF-03 | EX3-T1 | `check_env_leaks` đọc sai `.gitignore` khi quét thư mục con → báo nhầm `.env` | ✅ |
| AF-04 | EX3-T1 | Regex secret báo nhầm `autoComplete 'current-password' : 'new-password'` | ✅ |
| AF-05 | EX3-T2 | File test và comment fixture chứa nguyên key giả; `arrayContaining` che lỗi đếm thừa | ✅ |
| AF-06 | EX3-T3 | CLI agent: stdin dạng pipe làm readline đóng sớm → thoát mã 13 | ✅ |
| AF-07 | EX1-T4 → EX3 | Vitest không cài được → AI chạy test bằng shim tự viết | ✅ |
| AF-08 | EX1-T2 | `firebase.ts` throw ở module level → trắng trang khi thiếu env | ✅ |
| AF-09 | EX2-T1/T2 | Tên biến env server trong hướng dẫn lệch code (`CLIENT_ORIGIN`/`CORS_ORIGIN`, service account, cổng) | ✅ |
| AF-10 | HW2-T2 | `page.accessibility.snapshot()` trên slide không còn trong Playwright 1.66 → CDP `Accessibility.getFullAXTree` | ✅ |
| AF-11 | HW2-T3 | AI SDK 7: tên trên slide đúng; AF-02 nói sai "sẽ lỗi import"; stub `ai` tự viết sai kiểu `stoppedBy` | ✅ |
| AF-12 | HW2-T3 | MCP SDK v2: `ctx.mcpReq.elicitInput` đã deprecated → `inputRequired` | ✅ |
| AF-13 | HW2-T2 → T4 | `audit_wcag_route` báo "0 vi phạm" cho trang trắng do app crash | ✅ |
| AF-14 | HW2-T3 | CLI hỏi duyệt nhiều lần: readline mới cho mỗi câu làm mất câu trả lời đã đệm | ✅ |

---

## AF-01: MCP SDK v2: slide đúng, mẫu code v1 sai (EX3-T1)

**Prompt.** "EX3-T1: packages/mcp-audit-server (typescript). Slide yêu cầu @modelcontextprotocol/server v2 + registerTool + zod v4, check package nào thật sự có trên npm, lệch slide thì dùng cái thật và ghi rõ chỗ lệch…"

**Output sai.** Phần lớn code mẫu (và gợi ý AI quen tay) vẫn là SDK v1:
- `import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'`
- `server.tool(name, { shape }, cb)`
- `new StdioServerTransport()`

Cài `@modelcontextprotocol/server` theo slide rồi chép code đó sẽ không chạy, vì v2 đã bỏ `server.tool()`. `TASK_DECOMPOSITION.md` cũng đoán trước là slide "rất mới, có thể lệch".

**Root cause.** Dữ liệu huấn luyện và tutorial chủ yếu viết cho v1. `@modelcontextprotocol/sdk` 1.x vẫn còn được publish nên tên package nghe "đúng".

**Kết quả đối chiếu.** Slide **không lệch**. `@modelcontextprotocol/server` 2.0.0 là bản stable đi cùng spec 2026-07-28, và `McpServer` của v2 chỉ còn `registerTool`/`registerPrompt`/`registerResource`. Các khác biệt nhỏ đã áp dụng:

| Slide / v1 | Code thật (v2) |
|---|---|
| tự tạo `StdioServerTransport` + `connect` | `serveStdio(factory)` từ `@modelcontextprotocol/server/stdio` |
| `inputSchema` là object shape | `inputSchema: z.object(...)`, có thêm `outputSchema` → trả `structuredContent` |
| docs import `zod/v4` | repo dùng `zod` ^4 (cùng API) |

**Fix đã verify.**
- ✅ Đối chiếu docs v2 chính thức (`ts.sdk.modelcontextprotocol.io/v2`).
- ✅ Typecheck strict của package.
- ✅ 13 test handler: `isError: true` khi path sai; `structuredContent` khớp `outputSchema`.
- ✅ (bổ sung ở HW2-T4) MCP Inspector 2.20.0 `tools/list` thấy đủ 2 tool.

## AF-02: AI SDK 7: tên trên slide là tên thật, ghi chú "lệch slide" mới là sai (EX3-T3)

**Prompt.** "EX3-T3: agent/qaAgent.ts dùng ToolLoopAgent của ai sdk… tối đa 15 bước, applyPatch bắt buộc người dùng duyệt. Tên API thật trong ai sdk khác slide (isStepCount, toolApproval) thì dùng đúng và ghi chú."

**Output sai.** Ghi chú trong `TASK_DECOMPOSITION.md` và nhiều bài viết bảo đổi sang `stopWhen: stepCountIs(15)` và `needsApproval: true` trên tool. Đó là API của **AI SDK 6**. Ở v7 đây là tên cũ, không nên dùng cho code mới (bản đầu của mục này ghi "sẽ lỗi import" là sai, xem AF-11). Tương tự, `MockLanguageModelV3`/`V1` là mock của v6/v4.

**Root cause.** API đổi tên giữa major 6 và 7: `stepCountIs` → `isStepCount`, `needsApproval` trên tool → `toolApproval` trên agent. Các nguồn cũ không ghi rõ phiên bản.

**Fix đã verify.**
- `"ai": "^7.0.0"`, dùng `isStepCount(15)`, `toolApproval: { applyPatch: 'user-approval' }`, `MockLanguageModelV4` từ `ai/test`.
- Kết quả có part `tool-approval-request` (`approvalId`, `isAutomatic`, `toolCall`). Gửi lại `{ role: 'tool', content: [{ type: 'tool-approval-response', approvalId, approved }] }`.
- Trần 15 bước tính cho **cả phiên**: mỗi lượt resume tạo agent với phần ngân sách còn lại.
- ✅ Đối chiếu ai-sdk.dev (Loop Control, Tool Approvals, Testing).
- ✅ Typecheck.
- ✅ 5/5 test vòng duyệt (dừng chờ duyệt và chưa ghi file; duyệt thì ghi; từ chối giữ nguyên; không có người duyệt thì từ chối; model không dừng bị cắt ở 15 bước) chạy với một `ai` giả mô phỏng hành vi trong docs.
- ✅ (bổ sung ở HW2-T4) `npm test -w packages/mcp-audit-server` với `ai` 7.1.5 thật.

## AF-03: `check_env_leaks` báo nhầm `apps/api/.env` chưa bị ignore (EX3-T1)

**Prompt.** "2 tool check_env_leaks (key cứng, link herokuapp, .env chưa bị ignore)…"

**Output sai.** Bản đầu đọc `.gitignore` của **thư mục đang quét**. Quét `apps/api` thì không thấy `.gitignore` (nó ở gốc repo), nên báo `apps/api/.env` là "env-not-ignored" mức high, trong khi git thật vẫn ignore file này.

**Root cause.** Hiểu sai phạm vi `.gitignore`: rule ở gốc repo áp cho mọi đường dẫn tính từ gốc, không phải từ thư mục con.

**Fix đã verify.** Luôn đọc `.gitignore` ở root audit (`MCP_AUDIT_ROOT`) và so khớp bằng đường dẫn tính từ root. Parser theo đúng ngữ nghĩa git (thư mục cha bị ignore thì `!` không cứu được file con).
- ✅ Chạy trên repo thật, có `apps/api/.env` và `apps/web/.env.local`: 0 finding.
- ✅ Kiểm 17 đường dẫn mẫu so với `.gitignore` gốc (`.env`, `.env.*`, `!.env.example`, `Claude outputs/`, …) cho kết quả khớp git.

## AF-04: Regex secret báo nhầm giá trị `autoComplete` (EX3-T1)

**Prompt.** Như AF-03.

**Output sai.** Quét `apps/web` báo `hardcoded-secret` ở `AuthDialog.tsx:195`. Dòng đó là `autoComplete={isLogin ? 'current-password' : 'new-password'}`: regex coi `password' : '…'` là "biến password gán chuỗi".

**Root cause.** Regex cho phép tên biến bắt đầu ở bất kỳ đâu, kể cả giữa một chuỗi (`current-password`).

**Fix đã verify.** Thêm `(?<![\w-])` trước tên biến, và bỏ qua giá trị là placeholder (`test`, `example`, `your-`, `pass`, ≤ 5 ký tự…).
- ✅ Repo thật: 0 finding.
- ✅ Bộ mẫu vẫn bắt được `API_SECRET = '…'`, key `"apiKey": "…"`, Mongo URI có mật khẩu thật, và bỏ qua `user:pass@` trong `.env.example`.

## AF-05: Chính file test bị tool báo lộ key; test lỏng che lỗi (EX3-T2)

**Prompt.** "EX3-T2: fixture có key giả + 1 <div onClick> để chứng minh tool bắt được (có test vitest)…"

**Output sai.**
1. Test "source thật không có secret" fail vì `test/envLeaks.test.ts` chứa nguyên chuỗi key giả (dùng để assert "không bị lộ").
2. Comment trong fixture cũng nhắc nguyên key, nên tool báo 2 lần `aws-access-key` (dòng 2 và 3). Test dùng `expect.arrayContaining` nên không phát hiện; bảng kết quả Inspector trong docs ghi `high: 2` trong khi thực tế là 3.

**Root cause.** Dữ liệu test nằm trong vùng chính tool đó quét. Assertion "có chứa" thay vì "bằng đúng" nên không bắt được phần thừa.

**Fix đã verify.** Ghép key lúc chạy (`['AKIA', …].join('')`), bỏ key khỏi comment fixture, đổi assertion sang `toEqual` trên đúng danh sách finding.
- ✅ 13/13 test.
- ✅ Gọi handler với đúng input như bảng Inspector cho fixture `high: 2, medium: 1`, khớp `docs/playwright-snapshot.md`.

## AF-06: CLI agent thoát mã 13 khi stdin là pipe (EX3-T3)

**Prompt.** Như AF-02 ("applyPatch bắt buộc người dùng duyệt").

**Output sai.**
- `echo y | npm run agent:mock`: `ERR_USE_AFTER_CLOSE: readline was closed`.
- Không có stdin (CI): `Warning: Detected unsettled top-level await`, exit 13.

**Root cause.** Readline được tạo lúc khởi động và giữ suốt phiên. Stdin dạng pipe bị đọc hết, đóng trước khi agent kịp hỏi, và `rl.question` không reject khi stdin đóng.

**Fix đã verify.** Tạo readline đúng lúc hỏi. Nghe thêm sự kiện `close`: stdin đóng thì coi là **từ chối**, không bao giờ tự duyệt.
- ✅ `y` → `1/1 patch được duyệt`.
- ✅ `n` → `0/1`.
- ✅ `< /dev/null` → `0/1`, exit 0.

## AF-07: Vitest không cài được nên AI chạy test bằng shim (EX1-T4, EX2-T3/T4, EX3)

**Prompt.** "EX1-T4: … tách phần merge ra hàm thuần rồi viết test vitest cho vụ trùng _id với payload sai". Sau đó là các task có test ở EX2/EX3.

**Output sai.** Môi trường của AI không có mạng npm. AI báo "test qua" dựa trên **shim tự viết** giả lập `describe`/`it`/`expect`, không phải Vitest. Shim còn có bug riêng gây kết quả sai:
- `beforeEach` bị chạy như `afterEach` → báo 3/4 test `applyPatch` fail giả.
- Stub `it.each` sai kiểu → lỗi TypeScript giả.
- Thiếu `toHaveBeenCalledWith`.

Ngược lại, shim cũng có thể cho qua những gì Vitest thật đánh trượt (ví dụ ngữ nghĩa `not.toThrow(chuỗi)`).

**Root cause.** Sandbox không cài được package; "giả lập framework test" không tương đương chạy framework thật.

**Fix đã verify.** Mọi lần báo kết quả đều ghi rõ "chạy bằng shim". Khối lệnh commit luôn chạy `npm test` thật **trước** `git add`. Test dùng cú pháp chuẩn Vitest; tránh matcher có ngữ nghĩa mơ hồ (đổi `not.toThrow('x')` sang bắt message rồi `not.toContain`).
- ✅ EX1-T4 đã chạy Vitest thật trên máy (có `apps/web/node_modules/.vite/vitest/…/results.json`).
- ✅ (bổ sung ở HW2-T4) `npm test` ở gốc repo chạy bằng Vitest 3.2.7 thật, gồm cả test của EX2/EX3.

## AF-08: `firebase.ts` throw ở module level → trắng trang (EX1-T2)

**Prompt.** "EX1-T2: lib/firebase.ts bản modular, hook useAuthUser…"

**Output sai.** `firebase.ts` validate env rồi `throw new Error('Thiếu cấu hình Firebase…')` ngay khi import. Module này được import trước khi React render, nên thiếu `apps/web/.env.local` (máy mới clone, CI) làm **cả trang trắng**, không chỉ phần đăng nhập.

Tái hiện trên HEAD `feat(ex2-t4)`, build không có biến `VITE_FIREBASE_*`: `#root` rỗng, `pageerror: Thiếu cấu hình Firebase trong apps/web/.env.local: VITE_FIREBASE_API_KEY, …`.

**Root cause.** Coi "fail fast" ở server và ở client như nhau. Ở client, throw lúc import không có chỗ nào bắt và chặn toàn bộ cây React.

**Fix đã verify.**
- `firebase.ts` không throw nữa: export `auth: Auth | null` và `firebaseConfigError`.
- `useAuthUser` có trạng thái `unavailable`; header hiện "Đăng nhập chưa được cấu hình"; các hàm đăng nhập ném `FirebaseConfigError` có thông báo rõ.
- ✅ Cùng build không env: feed render đủ, 0 `pageerror`, 0 nút thiếu tên.
- ✅ `tests/e2e/feed.spec.ts` **qua** trên bản sửa và **trượt** trên bản cũ (không thấy heading `Evidence Feed`).
- CI chạy e2e không có `.env.local` nên lỗi này không quay lại được.

## AF-09: Tên biến env server trong hướng dẫn lệch code (EX2-T1/T2)

**Prompt.** "EX2-T1: … POST phải qua verifyFirebaseToken (firebase-admin, key đọc từ env)…", kèm hướng dẫn tạo `apps/api/.env`.

**Output sai.**
- Hướng dẫn dùng `CLIENT_ORIGIN`, còn code đọc `CORS_ORIGIN`.
- Service account được mô tả theo kiểu một file JSON / `GOOGLE_APPLICATION_CREDENTIALS`, còn code đọc 3 biến `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`.
- `.env.example` ghi cổng 4000, trong khi frontend gọi `VITE_API_URL=http://localhost:5000`.
- Nguy hiểm nhất: `CORS_ORIGIN` có giá trị mặc định, nên đặt `CLIENT_ORIGIN` thì server **lặng lẽ bỏ qua**, không báo gì.

**Root cause.** Hướng dẫn viết từ trí nhớ/quy ước phổ biến thay vì đọc `apps/api/src/config/env.ts` (nguồn sự thật). Schema có default che mất lỗi đặt sai tên.

**Fix đã verify.**
- `env.ts` tách thành `parseServerEnv()` và phát hiện tên cũ (`CLIENT_ORIGIN`, `FIREBASE_SERVICE_ACCOUNT*`, `GOOGLE_APPLICATION_CREDENTIALS`), báo lỗi "đổi thành …". Lỗi chỉ liệt kê tên biến, không in giá trị.
- `.env.example` đồng bộ `PORT=5000`, ghi chú `CORS_ORIGIN`; `AGENTS.md` có mục Env.
- ✅ 4 test `apps/api/src/config/env.test.ts`, gồm: đặt `CLIENT_ORIGIN` thì throw có chữ `đổi thành CORS_ORIGIN`; message không chứa giá trị secret.

## AF-10: `page.accessibility.snapshot()` không còn trong Playwright (HW2-T2)

**Prompt.** Yêu cầu tool `audit_wcag_route` đọc accessibility tree của trang, theo slide 31: `await page.accessibility.snapshot()`.

**Output sai.** Chép code slide vào Playwright 1.66 thì `page.accessibility` là `undefined`, gọi `.snapshot()` ném `TypeError`.

**Root cause.** API này bị đánh dấu deprecated nhiều phiên bản rồi gỡ hẳn. Slide và phần lớn code mẫu viết cho bản cũ.

**Fix đã verify.** `src/lib/a11ySnapshot.ts` gọi thẳng CDP `Accessibility.getFullAXTree`. Không dùng `locator.ariaSnapshot()` vì kết quả của nó không cho biết tên lấy từ label hay chỉ từ placeholder, mà tool cần phân biệt hai trường hợp này. Đổi lại, tool chỉ chạy được trên Chromium.
- ✅ Test trên Chromium thật: `broken.html` ra đúng 7 vi phạm, đúng phần tử và thứ tự; `clean.html` ra 0.

## AF-11: AI SDK 7: slide đúng, chính nhật ký này sai (HW2-T3)

**Prompt.** "qaAgent trong packages/mcp-dev-agent dùng ToolLoopAgent ai sdk với 3 tool, tối đa 15 bước, propose_a11y_patch bắt buộc duyệt (tên API thật khác slide như isStepCount, toolApproval thì dùng đúng và ghi chú)."

**Output sai.**
1. AF-02 khẳng định dùng `stepCountIs`/`needsApproval` với `ai@7` "sẽ lỗi import". Thực tế `ai` 7.1.5 vẫn export `stepCountIs` làm alias của `isStepCount`, và `needsApproval` chỉ deprecated.
2. Stub `ai` do AI tự viết ở EX3 khai `result.stoppedBy` là bắt buộc. Kiểu thật là tuỳ chọn, nên code qua typecheck với stub nhưng lỗi với package thật.

**Root cause.** Ở EX3 không cài được `ai` nên AI suy luận từ docs, rồi ghi suy luận như sự thật đã kiểm.

**Đối chiếu với slide** (đọc từ `.d.ts` của `ai` 7.1.5):

| Slide | `ai` 7.1.5 |
|---|---|
| `ToolLoopAgent` | Đúng tên |
| `stopWhen: isStepCount(15)` | Đúng tên; `stepCountIs` là alias cũ |
| Tool ghi file phải chờ duyệt | `toolApproval: { propose_a11y_patch: 'user-approval' }` trên agent |

**Fix đã verify.** Cài `ai` thật, bỏ stub, sửa câu sai ở AF-02.
- ✅ `test/qaAgent.test.ts` chạy `ai` 7.1.5 thật với `MockLanguageModelV4`: từ chối thì file không đổi, duyệt thì file bằng đúng kết quả áp diff, model lặp mãi bị cắt ở 15 bước.

## AF-12: MCP SDK v2: hỏi người dùng bằng `inputRequired`, không phải `elicitInput` (HW2-T3)

**Prompt.** "HW2-T3: tool propose_a11y_patch readOnlyHint false… chỉ ghi file khi người dùng duyệt."

**Output sai.** Cách quen tay là `await ctx.mcpReq.elicitInput(...)` ngay trong handler. Trong SDK v2 hàm này đã deprecated và ném lỗi với client dùng giao thức 2026-07-28.

**Root cause.** Giao thức mới bỏ việc server gọi ngược client giữa chừng. Server trả `input_required`, client hỏi người dùng rồi gọi lại tool kèm câu trả lời.

**Fix đã verify.** Trả `inputRequired({ requestState, inputRequests })`, đọc lại bằng `acceptedContent(...)`. SDK tự chuyển thành `elicitation/create` cho client cũ. Vì tool chạy lại từ đầu sau khi duyệt, diff được tính lại và so với diff đã xem trước khi ghi.
- ✅ Inspector 2.20.0, cả `--protocol-era legacy` và `modern`: duyệt thì file được ghi.
- ✅ `test/stdio.test.ts`: từ chối, đóng hộp thoại, câu trả lời sai dạng, source đổi giữa chừng, client không hỗ trợ hỏi → file không đổi.

## AF-13: Trang trắng được báo "0 vi phạm" (HW2-T2, phát hiện ở HW2-T4)

**Prompt.** Yêu cầu tool `audit_wcag_route` ở HW2-T2.

**Output sai.** Chạy fixture `a11y-app` bằng `npx vite` rồi gọi tool qua Inspector: `violationCount: 0`, dù trang có 3 lỗi. App crash với `React is not defined`, `#root` rỗng, nhưng HTTP vẫn là 200.

**Root cause.** Tool chỉ loại trang trả HTTP lỗi, quên rằng SPA hỏng vẫn trả 200. Fixture lại thiếu cấu hình JSX nên chỉ chạy được trong test, nơi cấu hình được truyền riêng.

**Fix đã verify.** Trang không có chữ, không có phần tử cần kiểm và không có ảnh/iframe thì trả `isError` kèm lỗi JS đầu tiên. Thêm `tsconfig.json` cho fixture.
- ✅ Test mới: `crash.html` → `isError` có `React is not defined`; `text-only.html` vẫn là 0 vi phạm.
- ✅ Gọi lại qua Inspector: đúng 3 vi phạm.

## AF-14: CLI mất câu trả lời khi hỏi duyệt nhiều patch (HW2-T3)

**Prompt.** Như AF-11.

**Output sai.** Chép cách của AF-06 (tạo readline mới mỗi lần hỏi). Với 2 patch và stdin là pipe `y`, `y`, câu trả lời thứ hai biến mất và CLI treo.

**Root cause.** Readline đầu tiên đã đọc cả hai dòng vào bộ đệm rồi bị đóng. Cách của AF-06 chỉ đúng khi phiên có một câu hỏi.

**Fix đã verify.** Một readline cho cả phiên, đọc từng dòng bằng async iterator; hết stdin thì coi là từ chối.
- ✅ `y,y` → 2/2 · `n,y` → 1/2 · `y` → 1/2 · không có stdin → 0/2, đều thoát mã 0.
