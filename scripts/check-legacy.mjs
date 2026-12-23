// "Zero legacy debt" (slide 19): code không còn GridFS, URL Heroku, API render cũ của React.
// Chạy: npm run check:legacy                 → quét cả repo, có vi phạm thì exit 1
//       node scripts/check-legacy.mjs <dir>  → chỉ quét một thư mục (ví dụ thử trên fixture)
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = resolve(fileURLToPath(import.meta.url), '../..')

const RULES = [
  { id: 'gridfs', regex: /gridfs/i, fix: 'Dùng Cloudinary signed upload (POST /api/v2/media/sign).' },
  { id: 'herokuapp', regex: /herokuapp/i, fix: 'Đọc base URL từ env (VITE_API_URL).' },
  {
    id: 'react-dom-render',
    // ReactDOM.render / ReactDOM.hydrate, hoặc import { render } from 'react-dom'.
    regex: /ReactDOM\s*\.\s*(?:render|hydrate)\b|\{[^}]*\b(?:render|hydrate)\b[^}]*\}\s*from\s*['"]react-dom['"]/,
    fix: "Dùng createRoot / hydrateRoot từ 'react-dom/client'.",
  },
]

// Tài liệu (.md) nhắc tên pattern để cấm nên không quét. File .env không bao giờ được đọc.
const EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.html', '.css', '.yml', '.yaml', '.example'])
const SKIPPED_DIRS = new Set([
  'node_modules',
  '.git',
  '.vite',
  'dist',
  'build',
  'coverage',
  'playwright-report',
  'test-results',
  'blob-report',
  '.patches',
  'Claude outputs',
  'fixtures', // fixture cố ý chứa lỗi
])

// File phải nhắc tên pattern vì chính nó là luật cấm / công cụ dò. Khai theo từng rule, không miễn cả file.
const ALLOWED = {
  'scripts/check-legacy.mjs': ['gridfs', 'herokuapp', 'react-dom-render'],
  'eslint.config.js': ['gridfs', 'herokuapp', 'react-dom-render'],
  'packages/mcp-audit-server/src/audits/envLeaks.ts': ['herokuapp'],
  'packages/mcp-audit-server/src/tools/checkEnvLeaks.ts': ['herokuapp'],
  'packages/mcp-audit-server/agent/qaAgent.ts': ['herokuapp'],
  'packages/mcp-audit-server/test/envLeaks.test.ts': ['herokuapp'],
}

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRS.has(entry.name)) yield* walk(full)
    } else if (entry.isFile() && EXTENSIONS.has(extname(entry.name))) {
      yield full
    }
  }
}

const target = resolve(process.argv[2] ?? REPO_ROOT)
if (!statSync(target, { throwIfNoEntry: false })?.isDirectory()) {
  console.error(`Không tìm thấy thư mục ${target}`)
  process.exit(2)
}

let scanned = 0
const violations = []
for (const file of walk(target)) {
  scanned += 1
  const path = relative(REPO_ROOT, file).split(sep).join('/')
  const rules = RULES.filter((rule) => !ALLOWED[path]?.includes(rule.id))
  const text = readFileSync(file, 'utf8')
  for (const rule of rules) {
    // Quét cả file (không theo từng dòng) để bắt được import viết trên nhiều dòng.
    for (const match of text.matchAll(new RegExp(rule.regex, `${rule.regex.flags}g`))) {
      const line = text.slice(0, match.index).split('\n').length
      violations.push(`${path}:${line}  [${rule.id}] ${match[0].replace(/\s+/g, ' ')}\n    → ${rule.fix}`)
    }
  }
}

if (violations.length > 0) {
  console.error(`Còn ${violations.length} chỗ legacy (${scanned} file):\n${violations.join('\n')}`)
  process.exit(1)
}
console.log(`OK: ${scanned} file, không còn ${RULES.map((rule) => rule.id).join(', ')}`)
