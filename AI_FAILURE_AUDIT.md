# AI_FAILURE_AUDIT: nhật ký lỗi do AI gây ra (Lab 6)

Mỗi mục có: **Ngày** · **Commit sửa** · **Prompt** · **Code sai** · **Nguyên nhân** · **Cách sửa** (kèm cách đã verify).

- Commit ghi `EX` nằm ở repo bài tập trên lớp `Lab6_EX`, ghi `HW` nằm ở repo này.
- Code sai có nhãn *dựng lại* được viết lại rút gọn từ mô tả lỗi, vì bản sai đã sửa trước khi commit. Không có nhãn là chép nguyên từ slide, tài liệu hoặc code cũ.

| # | Ngày | Task | Tóm tắt | Commit sửa |
|---|---|---|---|---|
| AF-01 | 2026-12-13 | EX3-T1 | Mẫu MCP SDK v1 `server.tool()` không chạy với v2 | EX `4d326c2` |
| AF-02 | 2026-12-13 | EX3-T3 | Gợi ý tên API AI SDK 6 cho dự án dùng AI SDK 7 | EX `03f2aea` |
| AF-03 | 2026-12-13 | EX3-T1 | `check_env_leaks` đọc sai `.gitignore`, báo nhầm `.env` | EX `4d326c2` |
| AF-04 | 2026-12-13 | EX3-T1 | Regex secret báo nhầm `autoComplete` | EX `4d326c2` |
| AF-05 | 2026-12-13 | EX3-T2 | File test tự chứa key giả; assertion lỏng che lỗi đếm thừa | EX `73cb9f7` |
| AF-06 | 2026-12-13 | EX3-T3 | CLI agent thoát mã 13 khi stdin là pipe | EX `03f2aea` |
| AF-07 | 2026-12-13 | EX1-T4 → EX3 | Báo "test qua" dựa trên shim tự viết, không phải Vitest | không có commit riêng |
| AF-08 | 2026-12-13 | EX1-T2 | `firebase.ts` throw ở module level → trắng trang | EX `16abb0a` |
| AF-09 | 2026-12-13 | EX2-T1/T2 | Tên biến env trong hướng dẫn lệch code | EX `16abb0a` |
| AF-10 | 2026-12-23 | HW2-T2 | `page.accessibility.snapshot()` không còn trong Playwright 1.66 | HW `469fa3e` |
| AF-11 | 2026-12-23 | HW2-T3 | Nhật ký ghi suy luận thành sự thật; stub `ai` sai kiểu | EX `ff8c326`, HW `7929186` |
| AF-12 | 2026-12-23 | HW2-T3 | `elicitInput` đã deprecated trong MCP SDK v2 | HW `e9dba0a` |
| AF-13 | 2026-12-23 | HW2-T2 → T4 | `audit_wcag_route` báo "0 vi phạm" cho trang trắng | HW `7929186` |
| AF-14 | 2026-12-23 | HW2-T3 | CLI mất câu trả lời khi hỏi duyệt nhiều lần | HW `e9dba0a` |
| AF-15 | 2026-12-23 | HW3-T3 | `Sentry.setMeasurement` theo slide 32 không gửi được số nào | HW `1563ff7` |
| AF-16 | 2026-12-23 | HW3-T2 | Badge thiếu tương phản, lint và MCP audit đều không bắt | HW `503d377` |
| AF-17 | 2026-12-23 | EX2-T1 → HW3-T4 | `npm start` của API không chạy được trên Render | HW `0b42571` |
| AF-18 | 2026-12-23 | EX2-T1 → deploy | `for await` trên change stream của Mongoose: realtime chết ngay khi khởi động | HW `<điền hash fix change stream>` |

Lấy hash để điền: `git log --oneline`.

---

## AF-01: Mẫu code MCP SDK v1 không chạy với v2 (EX3-T1)

**Ngày:** 2026-12-13 · **Commit sửa:** EX `4d326c2`

**Prompt.** "EX3-T1: packages/mcp-audit-server (typescript). Slide yêu cầu @modelcontextprotocol/server v2 + registerTool + zod v4, check package nào thật sự có trên npm, lệch slide thì dùng cái thật và ghi rõ chỗ lệch…"

**Code sai.** Phần lớn code mẫu và gợi ý AI quen tay vẫn là v1:

```ts
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
server.tool(name, { shape }, cb)
new StdioServerTransport()
```

**Nguyên nhân.** Dữ liệu huấn luyện và tutorial chủ yếu viết cho v1. Package v1 vẫn được publish nên tên nghe "đúng". `TASK_DECOMPOSITION.md` còn đoán slide có thể lệch, trong khi slide đúng.

**Cách sửa.**

| v1 | v2 (đang dùng) |
|---|---|
| `server.tool()` | `registerTool()` |
| tự tạo `StdioServerTransport` + `connect` | `serveStdio(factory)` từ `@modelcontextprotocol/server/stdio` |
| `inputSchema` là object shape | `z.object(...)`, có thêm `outputSchema` → trả `structuredContent` |

Verify: typecheck, 13 test handler, MCP Inspector 2.20.0 `tools/list` thấy đủ 2 tool.

## AF-02: Gợi ý tên API của AI SDK 6 cho dự án dùng AI SDK 7 (EX3-T3)

**Ngày:** 2026-12-13 · **Commit sửa:** EX `03f2aea`

**Prompt.** "EX3-T3: agent/qaAgent.ts dùng ToolLoopAgent của ai sdk… tối đa 15 bước, applyPatch bắt buộc người dùng duyệt. Tên API thật trong ai sdk khác slide (isStepCount, toolApproval) thì dùng đúng và ghi chú."

**Code sai.** `TASK_DECOMPOSITION.md` và nhiều bài viết bảo đổi tên trên slide thành:

```ts
stopWhen: stepCountIs(15)
needsApproval: true // đặt trên tool
```

**Nguyên nhân.** API đổi tên giữa major 6 và 7, các nguồn cũ không ghi phiên bản. Tên trên slide mới là tên của v7. (Bản đầu của mục này nói tên cũ "sẽ lỗi import", câu đó sai: xem AF-11.)

**Cách sửa.** `"ai": "^7.0.0"`, `isStepCount(15)`, `toolApproval: { applyPatch: 'user-approval' }`, mock bằng `MockLanguageModelV4` từ `ai/test`. Trần 15 bước tính cho cả phiên, kể cả các lượt chạy lại sau khi duyệt.

Verify: `npm test -w packages/mcp-audit-server` với `ai` 7.1.5 thật.

## AF-03: `check_env_leaks` báo nhầm `apps/api/.env` chưa bị ignore (EX3-T1)

**Ngày:** 2026-12-13 · **Commit sửa:** EX `4d326c2`

**Prompt.** "2 tool check_env_leaks (key cứng, link herokuapp, .env chưa bị ignore)…"

**Code sai** (*dựng lại*).

```ts
const gitignore = await readFile(path.join(scanDir, '.gitignore'), 'utf8')
```

Quét `apps/api` thì không thấy `.gitignore` (nó ở gốc repo), nên báo `env-not-ignored` mức high dù git thật vẫn ignore.

**Nguyên nhân.** Hiểu sai phạm vi: rule ở gốc repo áp cho mọi đường dẫn bên dưới.

**Cách sửa.** Luôn đọc `.gitignore` ở root audit (`MCP_AUDIT_ROOT`), so khớp bằng đường dẫn tính từ root.

Verify: repo thật có `apps/api/.env` và `apps/web/.env.local` → 0 finding; 17 đường dẫn mẫu cho kết quả khớp git.

## AF-04: Regex secret báo nhầm giá trị `autoComplete` (EX3-T1)

**Ngày:** 2026-12-13 · **Commit sửa:** EX `4d326c2`

**Prompt.** Như AF-03.

**Code sai.** Dòng bị báo là `hardcoded-secret`:

```tsx
autoComplete={isLogin ? 'current-password' : 'new-password'}
```

Regex coi `password' : '…'` là "biến password gán chuỗi".

**Nguyên nhân.** Regex cho tên biến bắt đầu ở bất kỳ đâu, kể cả giữa một chuỗi.

**Cách sửa.** Thêm `(?<![\w-])` trước tên biến, bỏ qua giá trị placeholder.

Verify: repo thật 0 finding; bộ mẫu vẫn bắt được secret viết cứng và Mongo URI có mật khẩu.

## AF-05: File test tự bị báo lộ key, assertion lỏng che lỗi (EX3-T2)

**Ngày:** 2026-12-13 · **Commit sửa:** EX `73cb9f7`

**Prompt.** "EX3-T2: fixture có key giả + 1 <div onClick> để chứng minh tool bắt được (có test vitest)…"

**Code sai** (*dựng lại*).

```ts
expect(findings).toEqual(expect.arrayContaining([awsKey, herokuUrl])) // thừa finding vẫn qua
```

Test chứa nguyên chuỗi key giả nên chính nó bị quét ra. Comment trong fixture cũng nhắc lại key, tool đếm 3 trong khi tài liệu ghi 2.

**Nguyên nhân.** Dữ liệu test nằm trong vùng tool quét; assertion "có chứa" thay vì "bằng đúng".

**Cách sửa.** Ghép key lúc chạy (`['AKIA', …].join('')`), bỏ key khỏi comment, dùng `toEqual` trên đúng danh sách.

Verify: 13/13 test, số liệu khớp `docs/playwright-snapshot.md`.

## AF-06: CLI agent thoát mã 13 khi stdin là pipe (EX3-T3)

**Ngày:** 2026-12-13 · **Commit sửa:** EX `03f2aea`

**Prompt.** Như AF-02 ("applyPatch bắt buộc người dùng duyệt").

**Code sai** (*dựng lại*).

```ts
const rl = createInterface({ input: stdin, output: stdout }) // tạo lúc khởi động
// … agent chạy vài giây …
const answer = await rl.question('Duyệt? ') // stdin dạng pipe đã đóng từ trước
```

`echo y | npm run agent:mock` → `ERR_USE_AFTER_CLOSE`; không có stdin → exit 13.

**Nguyên nhân.** Pipe bị đọc hết và đóng trước khi agent hỏi, `rl.question` không reject khi stdin đóng.

**Cách sửa.** Tạo readline đúng lúc hỏi; stdin đóng thì coi là từ chối. (Cách này chỉ đúng khi có một câu hỏi: xem AF-14.)

Verify: `y` → 1/1, `n` → 0/1, `< /dev/null` → 0/1 và exit 0.

## AF-07: Báo "test qua" dựa trên shim, không phải Vitest (EX1-T4, EX2-T3/T4, EX3)

**Ngày:** 2026-12-13 · **Commit sửa:** không có commit riêng, đây là lỗi quy trình

**Prompt.** "EX1-T4: … tách phần merge ra hàm thuần rồi viết test vitest cho vụ trùng _id với payload sai", rồi các task có test ở EX2/EX3.

**Code sai** (*dựng lại*). AI tự viết bản giả của framework test:

```ts
const beforeEach = (fn) => afterHooks.push(fn) // chạy sai thời điểm → báo 3/4 test fail giả
```

**Nguyên nhân.** Môi trường của AI lúc đó không cài được package npm. Giả lập framework test không tương đương chạy framework thật, có thể cho qua lỗi thật.

**Cách sửa.** Ghi rõ khi kết quả chưa chạy bằng công cụ thật; khối lệnh commit luôn chạy `npm test` trước `git add`.

Verify: từ HW2, `npm test` ở gốc repo chạy bằng Vitest 3.2.7 thật, gồm cả test của EX1–EX3.

## AF-08: `firebase.ts` throw ở module level → trắng trang (EX1-T2)

**Ngày:** 2026-12-13 · **Commit sửa:** EX `16abb0a`

**Prompt.** "EX1-T2: lib/firebase.ts bản modular, hook useAuthUser…"

**Code sai** (*dựng lại*).

```ts
if (!envResult.success) throw new Error('Thiếu cấu hình Firebase trong apps/web/.env.local: …')
```

Module này được import trước khi React render, nên máy không có `.env.local` (mới clone, CI) thấy trang trắng.

**Nguyên nhân.** Coi "fail fast" ở server và client như nhau. Ở client, throw lúc import chặn toàn bộ cây React.

**Cách sửa.** Export `auth: Auth | null` và `firebaseConfigError`; UI hiện "Đăng nhập chưa được cấu hình".

Verify: `tests/e2e/feed.spec.ts` qua trên bản sửa, trượt trên bản cũ. CI chạy không có `.env.local` nên lỗi không quay lại được.

## AF-09: Tên biến env trong hướng dẫn lệch code (EX2-T1/T2)

**Ngày:** 2026-12-13 · **Commit sửa:** EX `16abb0a`

**Prompt.** "EX2-T1: … POST phải qua verifyFirebaseToken (firebase-admin, key đọc từ env)…", kèm hướng dẫn tạo `apps/api/.env`.

**Code sai.** Hướng dẫn bảo đặt các biến mà code không đọc:

```dotenv
CLIENT_ORIGIN=…                    # code đọc CORS_ORIGIN
GOOGLE_APPLICATION_CREDENTIALS=…   # code đọc 3 biến FIREBASE_*
PORT=4000                          # web gọi http://localhost:5000
```

Vì `CORS_ORIGIN` có mặc định, server lặng lẽ bỏ qua `CLIENT_ORIGIN`.

**Nguyên nhân.** Viết theo quy ước phổ biến thay vì đọc `apps/api/src/config/env.ts`.

**Cách sửa.** `parseServerEnv()` phát hiện tên cũ và báo "đổi thành …", chỉ in tên biến.

Verify: 4 test ở `apps/api/src/config/env.test.ts`, gồm test message không chứa giá trị secret.

## AF-10: `page.accessibility.snapshot()` không còn trong Playwright (HW2-T2)

**Ngày:** 2026-12-23 · **Commit sửa:** HW `469fa3e`

**Prompt.** Yêu cầu tool `audit_wcag_route` đọc accessibility tree của trang, theo slide 31.

**Code sai.**

```ts
await page.accessibility.snapshot() // TypeError: page.accessibility là undefined ở Playwright 1.66
```

**Nguyên nhân.** API bị deprecated rồi gỡ hẳn. Slide và phần lớn code mẫu viết cho bản cũ.

**Cách sửa.** `src/lib/a11ySnapshot.ts` gọi CDP `Accessibility.getFullAXTree`. Không dùng `locator.ariaSnapshot()` vì nó không cho biết tên lấy từ label hay chỉ từ placeholder. Đổi lại, tool chỉ chạy trên Chromium.

Verify: Chromium thật, `broken.html` ra đúng 7 vi phạm, `clean.html` ra 0.

## AF-11: Nhật ký ghi suy luận thành sự thật; stub `ai` sai kiểu (HW2-T3)

**Ngày:** 2026-12-23 · **Commit sửa:** EX `ff8c326` (kiểu `stoppedBy`), HW `7929186` (nội dung AF-02)

**Prompt.** "qaAgent trong packages/mcp-dev-agent dùng ToolLoopAgent ai sdk với 3 tool, tối đa 15 bước, propose_a11y_patch bắt buộc duyệt (tên API thật khác slide như isStepCount, toolApproval thì dùng đúng và ghi chú)."

**Code sai** (*dựng lại*). Stub AI tự viết ở EX3:

```ts
type Result = { stoppedBy: StoppedBy } // kiểu thật: stoppedBy?: …
```

Code qua typecheck với stub nhưng lỗi với package thật. AF-02 cũng khẳng định `stepCountIs` "sẽ lỗi import"; thực tế `ai` 7.1.5 vẫn export nó làm alias của `isStepCount`, còn `needsApproval` chỉ deprecated.

**Nguyên nhân.** Không cài được `ai` nên AI suy luận từ docs, rồi ghi như đã kiểm.

**Cách sửa.** Cài `ai` thật, bỏ stub, đọc tên từ `.d.ts`: `ToolLoopAgent`, `isStepCount(15)`, `toolApproval` đều đúng như slide.

Verify: `test/qaAgent.test.ts` chạy `ai` 7.1.5 thật.

## AF-12: `elicitInput` đã deprecated trong MCP SDK v2 (HW2-T3)

**Ngày:** 2026-12-23 · **Commit sửa:** HW `e9dba0a`

**Prompt.** "HW2-T3: tool propose_a11y_patch readOnlyHint false… chỉ ghi file khi người dùng duyệt."

**Code sai** (*dựng lại*).

```ts
const answer = await ctx.mcpReq.elicitInput({ … }) // ném lỗi với client dùng giao thức 2026-07-28
```

**Nguyên nhân.** Giao thức mới bỏ việc server gọi ngược client giữa chừng: server trả `input_required`, client hỏi người dùng rồi gọi lại tool.

**Cách sửa.** Trả `inputRequired({ requestState, inputRequests })`, đọc lại bằng `acceptedContent(...)`. Tool chạy lại từ đầu sau khi duyệt, nên diff được tính lại và so với diff đã xem trước khi ghi.

Verify: Inspector 2.20.0 ở cả hai giao thức; `test/stdio.test.ts` phủ từ chối, đóng hộp thoại, trả lời sai dạng, source đổi giữa chừng.

## AF-13: Trang trắng được báo "0 vi phạm" (HW2-T2, phát hiện ở HW2-T4)

**Ngày:** 2026-12-23 · **Commit sửa:** HW `7929186`

**Prompt.** Yêu cầu tool `audit_wcag_route` ở HW2-T2.

**Code sai.**

```ts
const violations = parseA11ySnapshot(await captureA11yTree(page))
return { violationCount: violations.length, violations }
```

App crash với `React is not defined`, `#root` rỗng, HTTP vẫn 200 → `violationCount: 0` dù trang có 3 lỗi.

**Nguyên nhân.** Tool chỉ loại trang trả HTTP lỗi, quên rằng SPA hỏng vẫn trả 200.

**Cách sửa.** Trang không có chữ, phần tử cần kiểm, ảnh hay iframe thì trả `isError` kèm lỗi JS đầu tiên.

Verify: `crash.html` → `isError`; `text-only.html` vẫn là 0; gọi lại qua Inspector ra đúng 3 vi phạm.

## AF-14: CLI mất câu trả lời khi hỏi duyệt nhiều patch (HW2-T3)

**Ngày:** 2026-12-23 · **Commit sửa:** HW `e9dba0a`

**Prompt.** Như AF-11.

**Code sai** (*dựng lại*). Chép cách của AF-06:

```ts
async function askApproval() {
  const rl = createInterface({ input: stdin }) // mỗi câu hỏi một readline mới
  try { return await rl.question('…') } finally { rl.close() }
}
```

Hai patch, stdin là pipe `y`, `y`: câu thứ hai biến mất và CLI treo.

**Nguyên nhân.** Readline đầu đã đọc cả hai dòng vào bộ đệm rồi bị đóng.

**Cách sửa.** Một readline cho cả phiên, đọc bằng async iterator; hết stdin thì coi là từ chối.

Verify: `y,y` → 2/2, `n,y` → 1/2, `y` → 1/2, không có stdin → 0/2, đều thoát mã 0.

## AF-15: `Sentry.setMeasurement` theo slide 32 không gửi được số nào (HW3-T3)

**Ngày:** 2026-12-23 · **Commit sửa:** HW `1563ff7`

**Prompt.** "HW3-T3: src/lib/observability.ts: @sentry/react init với browserTracingIntegration… đo LCP, INP, CLS bằng web-vitals rồi Sentry.setMeasurement."

**Code sai.** Slide 32:

```ts
export function trackCoreWebVitals(metric: { name: string; value: number }) {
  Sentry.setMeasurement(metric.name, metric.value, 'millisecond')
}
```

Không báo lỗi, không cảnh báo, nhưng Sentry không nhận được LCP, INP hay CLS.

**Nguyên nhân.** Ba lỗi chồng nhau:
1. `setMeasurement` chỉ gắn số vào span đang chạy. LCP/CLS chốt lúc rời trang, INP sau thao tác, khi span pageload đã đóng.
2. `@sentry/react` 11 mặc định `traceLifecycle: 'stream'`. Chế độ này không đưa measurement vào dữ liệu gửi đi.
3. CLS là tỉ lệ, không phải mili giây.

**Cách sửa.** Mỗi chỉ số một transaction ngắn (`startSpan` với `forceTransaction: true`), đặt `traceLifecycle: 'static'`, CLS dùng đơn vị `none`. Tắt thêm `dataCollection`, vì v11 mặc định thu cả body và cookie.

Verify: `tests/e2e/observability.spec.ts` đọc envelope gửi đi trên Chromium thật. Test qua với bản sửa; trượt khi gọi `setMeasurement` trần, và trượt khi bỏ `traceLifecycle: 'static'`.

## AF-16: Badge thiếu tương phản, lint và MCP audit đều không bắt (HW3-T2)

**Ngày:** 2026-12-23 · **Commit sửa:** HW `503d377`

**Prompt.** "HW3-T2: tab "Man Dan FC Tracker"… a11y đủ để lighthouse >= 95."

**Code sai.** CSS của feed từ EX1:

```css
.badge { background: #16a34a; color: #fff; font-size: 0.7rem; } /* 3.29:1, cần 4.5:1 */
```

**Nguyên nhân.** jsx-a11y chỉ đọc JSX, `audit_wcag_route` chỉ xét tên và heading. Không công cụ nào trong repo đo màu, nên "a11y sạch" bị hiểu rộng hơn thực tế.

**Cách sửa.** Nền `#15803d`.

Verify: Lighthouse a11y trên bản build: feed 96 → 100, tracker 100.

## AF-17: `npm start` của API không chạy được trên Render (EX2-T1, phát hiện ở HW3-T4)

**Ngày:** 2026-12-23 · **Commit sửa:** HW `0b42571`

**Prompt.** "HW3-T4: README.md: … deploy web lên vercel và api lên render (env set ở đâu, CORS, firebase authorized domains, service account qua env)."

**Code sai.** `apps/api/package.json`:

```json
"start": "node --env-file=.env dist/index.js"
```

Render cấp env qua biến môi trường, không có file `.env` → `node: .env: not found`, service dừng ngay.

**Nguyên nhân.** Script viết cho máy local rồi mặc nhiên coi là lệnh production.

**Cách sửa.** Giữ script cho local; README dùng Start Command `node apps/api/dist/index.js`.

Verify: clone sạch, `NODE_ENV=production`, build rồi chạy lệnh đó: server đọc env từ môi trường (dừng ở bước validate vì chưa có env). Sau đó deploy thật lên Render: `/api/health` trả `{"ok":true}`.

## AF-18: `for await` trên change stream của Mongoose (EX2-T1, phát hiện khi deploy)

**Ngày:** 2026-12-23 · **Commit sửa:** HW `<điền hash fix change stream>`

**Prompt.** "EX2-T1: … change stream bắt insert rồi pusher.trigger('posts', 'inserted', doc)."

**Code sai.** `apps/api/src/changeStream.ts`:

```ts
const stream = Post.watch<PostRecord, PostInsertChange>([{ $match: { operationType: 'insert' } }])
for await (const change of stream) { /* pusher.trigger */ }
```

Log trên Render: `[change-stream] dừng vì lỗi: TypeError: stream is not async iterable`. API vẫn chạy, `/api/health` vẫn xanh, nhưng bài mới không được đẩy sang Pusher.

**Nguyên nhân.** `Model.watch()` trả về lớp `ChangeStream` của Mongoose (một `EventEmitter`), không phải change stream của MongoDB driver vốn dùng được `for await`. Kiểu TypeScript vẫn cho qua, và không có test nào chạy tới `watchPostInserts`. Người đăng thấy card tạm nên lỗi bị che.

**Cách sửa.** Dùng `stream.on('change' | 'error' | 'close')`, nối hàng đợi để giữ đúng thứ tự.

Verify: `apps/api/src/changeStream.test.ts` chạy lớp `ChangeStream` thật của Mongoose 8.24.13 với driver giả: 3 test trượt ở code cũ với đúng thông báo trên, qua với bản sửa.
