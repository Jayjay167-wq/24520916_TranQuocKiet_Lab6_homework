# EX3-T2 — Chứng minh MCP audit server bắt lỗi + Playwright snapshot trang feed

## 1. Lỗi gài cố ý (fixture)

`packages/mcp-audit-server/fixtures/leaky-app/` chứa lỗi **cố tình** (không có secret thật):

| File | Dòng | Lỗi gài | Tool | Kết quả mong đợi |
|---|---|---|---|---|
| `src/config.ts` | 3 | AWS key mẫu `AKIA…EXAMPLE` | `check_env_leaks` | `hardcoded-secret` / `aws-access-key` |
| `src/config.ts` | 4 | `ADMIN_PASSWORD = '…'` | `check_env_leaks` | `hardcoded-secret` / `generic-secret` |
| `src/config.ts` | 5 | URL `*.herokuapp.com` | `check_env_leaks` | `herokuapp-url` |
| `src/LikeBadge.tsx` | 10 | `<div onClick={() => onLike()}>` | `audit_wcag_buttons` | `clickable-non-interactive` |
| `src/LikeBadge.tsx` | 11 | `<button>` chỉ có icon `aria-hidden` | `audit_wcag_buttons` | `button-missing-label` |

Rule `.env` chưa bị ignore được test bằng thư mục tạm (không commit file `.env` vào repo được vì `.gitignore` gốc đã chặn).

Kiểm chứng tự động: `npm test -w packages/mcp-audit-server`. Hai file `test/envLeaks.test.ts` và `test/wcagButtons.test.ts` (13 case) kiểm tra:

- đúng rule ở đúng dòng;
- evidence luôn bị che (`AKIA…(20 ký tự)`), không trả nguyên secret;
- đường dẫn ngoài root trả `isError: true`;
- `structuredContent` khớp `outputSchema`;
- source thật (`apps/web/src`, cả repo trừ fixture) cho **0** lỗi.

## 2. Gọi tool bằng MCP Inspector

```powershell
cd D:\Web\Lab6_EX
npm run build -w packages/mcp-audit-server
npx @modelcontextprotocol/inspector node packages/mcp-audit-server/dist/src/index.js
```

Server lấy thư mục đang đứng làm `MCP_AUDIT_ROOT` (chạy từ gốc repo), log chỉ ra stderr. Trong Inspector: **Connect → Tools → List Tools** phải thấy `check_env_leaks` và `audit_wcag_buttons`, mỗi tool có cả input schema và output schema.

| Gọi | Input | Phải thấy |
|---|---|---|
| `check_env_leaks` | `{ "path": "packages/mcp-audit-server/fixtures/leaky-app" }` | `summary: { high: 2, medium: 1, total: 3 }` |
| `audit_wcag_buttons` | `{ "path": "packages/mcp-audit-server/fixtures/leaky-app" }` | `summary: { clickableNonInteractive: 1, buttonMissingLabel: 1, total: 2 }` |
| `audit_wcag_buttons` | `{ "path": "apps/web/src" }` | `total: 0` |
| `check_env_leaks` | `{ "path": ".", "ignore": ["packages/mcp-audit-server/fixtures"] }` | `total: 0` |
| `check_env_leaks` | `{ "path": "../.." }` | kết quả có `isError: true`, text "nằm ngoài thư mục được phép audit" |

Dùng server trong Claude Code: `claude mcp add lab6-audit -- node packages/mcp-audit-server/dist/src/index.js`

## 3. Playwright MCP `browser_snapshot` trang feed

```powershell
claude mcp add playwright npx @playwright/mcp@latest
npm run dev
```

Prompt cho agent: *"Dùng playwright: browser_navigate http://localhost:5173 rồi browser_snapshot. Liệt kê mọi button không có tên."*

Snapshot là cây accessibility (role + tên truy cập được). Một nút thiếu nhãn sẽ hiện là `- button` trơn, không có `"tên"`.

## 4. Kết quả

### 4.1 Snapshot (đã chạy)

Snapshot dưới đây lấy từ HEAD `feat(ex2-t4)`, chạy **trong môi trường build của Claude** chứ không phải trên máy bạn:

- Trang được bundle bằng esbuild và mở trong Chromium (Playwright 1.63), lấy bằng `locator('body').ariaSnapshot()`.
- Định dạng giống `browser_snapshot` của Playwright MCP, chỉ thiếu phần `[ref=eN]`.
- Firebase và Pusher được thay bằng stub không gọi mạng, ở trạng thái chưa đăng nhập.

```yaml
- banner:
  - heading "Evidence Feed" [level=1]
  - button "Đăng nhập"
- main:
  - region "Stories":
    - heading "Stories" [level=2]
    - list:
      - listitem:
        - button "Xem story của himass"
      - listitem:
        - button "Xem story của tanvuu"
      - listitem:
        - button "Xem story của mod.xacminh (đã xem)"
      - listitem:
        - button "Xem story của congdong.justice (đã xem)"
  - region "Đăng bằng chứng":
    - heading "Đăng bằng chứng" [level=2]
    - paragraph: Đăng nhập để đăng bằng chứng.
    - button "Đăng nhập để đăng"
  - paragraph: "Realtime: chưa cấu hình Pusher"
  - region "Bằng chứng mới nhất":
    - heading "Bằng chứng mới nhất" [level=2]
    - list:
      - listitem:
        - article "mod.xacminh Đã xác minh":
          - heading "mod.xacminh Đã xác minh" [level=3]
          - time: 14:30 11/12/26
          - paragraph: "[Mod] Đã xác minh clip recoil M416 của TanVuu: …"
          - button "Thích bài của mod.xacminh"
          - button "Xác minh bằng chứng của mod.xacminh"
          - button "Chia sẻ bài của mod.xacminh"
          - paragraph: 214 lượt thích
          - status
      # … 4 bài còn lại cùng cấu trúc: tanvuu, himass, congdong.justice và 1 bài mod.xacminh
```

Sau khi focus "Thích bài của tanvuu" và nhấn Enter:

```yaml
- button "Thích bài của tanvuu" [pressed]
- paragraph: 343 lượt thích
```

### 4.2 Đánh giá

| Kiểm tra | Kết quả |
|---|---|
| Nút không có tên (`- button` trơn) | **0 / 21** |
| `div`/`span` bắt click | 0 (audit_wcag_buttons trên `apps/web/src` = 0) |
| Phím Tab đi qua mọi nút theo thứ tự đọc | Có: 21 nút, từ header → stories → form → 15 nút action |
| Like/Verify/Share là toggle `aria-pressed` | Có: `aria-pressed` từ `false` → `true` khi nhấn Enter, snapshot hiện `[pressed]` |
| Lỗi / warning console khi tải trang | 0 |

Ghi nhận thêm (không phải lỗi WCAG): hai bài của `mod.xacminh` có nút cùng tên, ví dụ "Thích bài của mod.xacminh". Screen reader vẫn phân biệt được qua `article` cha, nhưng có thể thêm giờ đăng vào nhãn nếu muốn rõ hơn (WCAG 2.4.6).

### 4.3 Chạy lại trên máy bạn

Sau khi chạy bước 3 bằng Playwright MCP thật, dán output `browser_snapshot` vào đây và đối chiếu bảng 4.2. Test e2e `tests/e2e/feed.spec.ts` (EX3-T4) cũng kiểm tra đúng tiêu chí "không có button không tên" trên CI.
