import { existsSync } from 'node:fs'
import path from 'node:path'
import { stderr, stdin } from 'node:process'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { getAuditRoot } from '../../mcp-audit-server/src/lib/paths.js'
import { createDemoApp } from './demoApp.js'
import { createMockDevModel } from './mockModel.js'
import { MAX_AGENT_STEPS, resolveModelFromEnv, runDevAgent, type ApprovePatch } from './qaAgent.js'

const envFile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.env')
if (existsSync(envFile)) process.loadEnvFile(envFile)

const { values } = parseArgs({
  options: {
    mock: { type: 'boolean', default: false },
    url: { type: 'string', default: 'http://localhost:5173/' },
    path: { type: 'string', default: 'apps/web/src' },
  },
})

// Một bộ đọc cho cả phiên: tạo lại ở mỗi câu hỏi sẽ mất các dòng đã đệm, và không nhận ra stdin đã đóng.
const readline = createInterface({ input: stdin })
const answers = readline[Symbol.asyncIterator]()

const askApproval: ApprovePatch = async ({ diff, fixes, unresolved }) => {
  console.error('\n[dev-agent] propose_a11y_patch đề xuất:')
  for (const { file, line, description } of fixes) console.error(`  - ${file}:${line} ${description}`)
  for (const { location, reason } of unresolved) console.error(`  ! ${location ?? 'không rõ vị trí'}: ${reason}`)
  console.error(`\n${diff}`)

  stderr.write('Ghi patch này vào source? (y/N) ')
  const { value: answer, done } = await answers.next()
  if (done) return { approved: false, reason: 'Không có người duyệt (stdin đã đóng)' }
  return /^(?:y|yes|có|co)$/i.test(answer.trim()) ? { approved: true } : { approved: false, reason: 'Người dùng từ chối' }
}

const demo = values.mock ? await createDemoApp() : null
const page = await demo?.serve()
try {
  if (demo) console.error(`[dev-agent] model giả, chạy trên bản sao fixture: ${demo.root}`)
  const result = await runDevAgent({
    root: demo?.root ?? getAuditRoot(),
    model: page ? createMockDevModel({ url: page.url, file: 'src/BrokenPost.tsx' }) : resolveModelFromEnv(),
    prompt: `Audit trang ${values.url} (source ở ${values.path}). Khi quét secret, bỏ qua các thư mục fixtures. Sửa lỗi a11y tìm được.`,
    approve: askApproval,
  })
  console.log(result.text)
  const approved = result.approvals.filter((item) => item.approved).length
  console.error(
    `\n[dev-agent] ${result.stepsUsed}/${MAX_AGENT_STEPS} bước, dừng vì: ${result.stoppedBy}, ${approved}/${result.approvals.length} patch được duyệt`,
  )
} finally {
  readline.close()
  await page?.close()
  await demo?.cleanup()
}
