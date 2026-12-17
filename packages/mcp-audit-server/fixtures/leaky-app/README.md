# Fixture cố ý sai (EX3-T2)

Thư mục này **cố tình chứa lỗi** để chứng minh 2 tool MCP bắt được:

| File | Lỗi gài | Tool phải báo |
|---|---|---|
| `src/config.ts` | AWS key giả `AKIA…EXAMPLE` (key mẫu trong docs AWS), mật khẩu admin viết cứng, URL Heroku | `check_env_leaks`: 2 × `hardcoded-secret`, 1 × `herokuapp-url` |
| `src/LikeBadge.tsx` | `<div onClick>` + `<button>` chỉ có icon `aria-hidden` | `audit_wcag_buttons`: 1 × `clickable-non-interactive`, 1 × `button-missing-label` |

Không có key thật nào ở đây. Thư mục bị loại khỏi ESLint/typecheck; khi quét cả repo dùng
`ignore: ["packages/mcp-audit-server/fixtures"]`.
