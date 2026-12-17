// Kiểm tra bundle web (apps/web/dist) không chứa secret của server.
// Đọc apps/api/.env để biết giá trị cần dò nhưng CHỈ in tên biến, không bao giờ in giá trị.
// Chạy: npm run build -w apps/web, rồi npm run check:secrets
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { parseEnv } from 'node:util'

const ENV_FILE = 'apps/api/.env'
const DIST_DIR = 'apps/web/dist'
const SECRET_KEY_PATTERN = /SECRET|PRIVATE_KEY|PASSWORD|MONGODB_URI|CLIENT_EMAIL/

for (const path of [ENV_FILE, DIST_DIR]) {
  if (!existsSync(path)) {
    console.error(`Không tìm thấy ${path}. Build web trước: npm run build -w apps/web`)
    process.exit(2)
  }
}

const env = parseEnv(readFileSync(ENV_FILE, 'utf8'))
const needles = Object.entries(env)
  .filter(([key, value]) => SECRET_KEY_PATTERN.test(key) && value && value.length >= 8)
  .flatMap(([key, value]) => {
    if (!key.includes('PRIVATE_KEY')) return [[key, value]]
    // Private key: dò từng dòng base64 dài thay vì cả khối PEM.
    return value
      .replace(/\\n/g, '\n')
      .split('\n')
      .filter((line) => line.length >= 32 && !line.startsWith('-----'))
      .map((line) => [key, line])
  })

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) yield* walk(full)
    else yield full
  }
}

const leaks = new Set()
for (const file of walk(DIST_DIR)) {
  const content = readFileSync(file, 'utf8')
  for (const [key, value] of needles) {
    if (content.includes(value)) leaks.add(`${key} → ${relative('.', file)}`)
  }
}

const checkedKeys = [...new Set(needles.map(([key]) => key))]
if (leaks.size > 0) {
  console.error('LỘ SECRET trong bundle web:')
  for (const leak of leaks) console.error(`  - ${leak}`)
  process.exit(1)
}
console.log(`OK: không thấy ${checkedKeys.length} secret (${checkedKeys.join(', ')}) trong ${DIST_DIR}`)
