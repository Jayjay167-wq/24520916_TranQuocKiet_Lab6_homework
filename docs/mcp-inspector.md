# Gọi 3 tool của mcp-dev-agent bằng MCP Inspector

Đã chạy với Inspector 2.20.0, cần Node `^22.23.4`, `^24.22.1` hoặc `>=26.12.1` (cao hơn yêu cầu của repo). Mọi lệnh gõ ở gốc repo, trong PowerShell.

## Chuẩn bị

```powershell
npm install
npx playwright install chromium
npm run build -w packages/mcp-dev-agent
```

Bước duyệt ở dưới có ghi file, nên chạy trên một bản sao. Đừng ghi thẳng vào `fixtures/`: test cần fixture còn nguyên lỗi.

```powershell
Copy-Item -Recurse packages/mcp-dev-agent/fixtures "$env:TEMP\mcp-demo"
```

Mở thêm một cửa sổ PowerShell để chạy trang có lỗi a11y, và để nó chạy:

```powershell
npx vite packages/mcp-dev-agent/fixtures/a11y-app --port 5199 --strictPort
```

## Giao diện web

```powershell
npx @modelcontextprotocol/inspector@2.20.0 -e "MCP_AUDIT_ROOT=$env:TEMP\mcp-demo" node packages/mcp-dev-agent/dist/mcp-dev-agent/src/index.js
```

Mở địa chỉ có `MCP_INSPECTOR_API_TOKEN` in ra ở terminal, bật công tắc kết nối của server `node`, rồi chọn tab **Tools**. Phải thấy **Tools (3)**.

| Tool | Quyền | Nhập | Kết quả mong đợi |
|---|---|---|---|
| `scan_env_secrets` | `readOnlyHint: true` | `path` = `leaky-secrets` | `findingCount: 7`, giá trị secret bị che (bản sao không có `.gitignore` nên thêm 1 mục so với `--cli` ở dưới) |
| `audit_wcag_route` | `readOnlyHint: true` | `url` = `http://localhost:5199` | `violationCount: 3`: 1 nút không tên, 2 ô nhập thiếu label |
| `propose_a11y_patch` | `readOnlyHint: false`, nhãn *destructive* | `file` = `a11y-app/src/BrokenPost.tsx`, `apply` bỏ trống | `applied: false`, 3 mục trong `fixes`, 1 mục trong `unresolved` |

Nút ♥ nằm trong `unresolved` vì source không cho biết nhãn là gì. Muốn sửa cả nút này, đưa vi phạm vào `violations` kèm `label`, ví dụ `"Thích bài viết"`.

### Kiểm bước duyệt

1. Ở `propose_a11y_patch`, giữ `file` như trên, tick `apply`, bấm **Execute Tool**.
2. Hộp thoại **Elicitation Request** hiện diff. Inspector dồn diff thành một đoạn, nên muốn đọc rõ thì xem trường `diff` của lần gọi không có `apply`.
3. Bấm **Decline** hoặc **Cancel**: `applied: false`. Kiểm file chưa đổi:

   ```powershell
   Select-String "aria-label" "$env:TEMP\mcp-demo\a11y-app\src\BrokenPost.tsx"
   ```

   Không in ra dòng nào.
4. Gọi lại, tick `approve`, bấm **Submit**: `applied: true`, lệnh trên in ra dòng có `aria-label="Họ tên"`.

Nút **Submit** bị khoá cho tới khi tick `approve`. Thêm `--protocol-era modern` trước `node` để thử giao thức 2026-07-28; các bước giống hệt.

Dọn bản sao: `Remove-Item -Recurse "$env:TEMP\mcp-demo"`.

## Dòng lệnh (`--cli`)

Dùng khi chỉ cần kiểm nhanh, không mở trình duyệt.

```powershell
npx @modelcontextprotocol/inspector@2.20.0 --cli node packages/mcp-dev-agent/dist/mcp-dev-agent/src/index.js --method tools/list
npx @modelcontextprotocol/inspector@2.20.0 --cli node packages/mcp-dev-agent/dist/mcp-dev-agent/src/index.js --method tools/call --tool-name scan_env_secrets --tool-arg path=packages/mcp-dev-agent/fixtures/leaky-secrets
npx @modelcontextprotocol/inspector@2.20.0 --cli node packages/mcp-dev-agent/dist/mcp-dev-agent/src/index.js --method tools/call --tool-name audit_wcag_route --tool-arg url=http://localhost:5199
npx @modelcontextprotocol/inspector@2.20.0 --cli node packages/mcp-dev-agent/dist/mcp-dev-agent/src/index.js --method tools/call --tool-name propose_a11y_patch --tool-arg file=packages/mcp-dev-agent/fixtures/a11y-app/src/BrokenPost.tsx
```

`--cli` không hỏi được người dùng, nên gọi với `apply=true` sẽ trả `isError: true` và không ghi gì. Đây là hành vi đúng.

`scan_env_secrets` ở đây ra `findingCount: 6`; hai tool còn lại cho kết quả như bảng trên.

## Khi gặp lỗi

| Thông báo | Cách xử lý |
|---|---|
| `Chưa cài Chromium cho Playwright` | `npx playwright install chromium`. Nếu có đặt `PLAYWRIGHT_BROWSERS_PATH`, truyền lại bằng `-e`: Inspector không chuyển biến môi trường của shell cho server |
| `Không mở được http://localhost:5199` | Cửa sổ chạy `npx vite` đã tắt |
| `render ra trang trắng` | App crash lúc khởi động, xem phần `Lỗi JS` trong thông báo |
| `Cannot find module …/dist/…` | Chưa build, hoặc không đứng ở gốc repo |
