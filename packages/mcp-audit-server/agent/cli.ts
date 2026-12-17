import { existsSync } from 'node:fs'
import { cp, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { stdin, stderr } from 'node:process'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
import { getAuditRoot } from '../src/lib/paths.js'
import { createMockQaModel } from './mockModel.js'
import { MAX_AGENT_STEPS, resolveModelFromEnv, runQaAgent, type PatchApprovalRequest } from './qaAgent.js'

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const envFile = path.join(PACKAGE_ROOT, '.env')
if (existsSync(envFile)) process.loadEnvFile(envFile)

const args = process.argv.slice(2)
const mock = args.includes('--mock') || process.env.QA_AGENT_MODEL === 'mock'
const targetIndex = args.indexOf('--path')
const target = targetIndex !== -1 ? (args[targetIndex + 1] ?? '.') : '.'

// Chế độ mock chạy trên BẢN SAO fixture trong thư mục tạm → duyệt patch cũng không đụng repo.
let root = getAuditRoot()
if (mock) {
  root = await mkdtemp(path.join(tmpdir(), 'lab6-qa-agent-'))
  await cp(path.join(PACKAGE_ROOT, 'fixtures/leaky-app'), root, { recursive: true })
  console.error(`[qa-agent] mock model, chạy trên bản sao fixture: ${root}`)
}

// Tạo readline đúng lúc hỏi (không giữ suốt phiên): stdin dạng pipe sẽ không bị đọc/đóng trước khi cần.
async function askApproval(request: PatchApprovalRequest) {
  const { file, find, replace, reason } = request.input
  console.error(`\n[qa-agent] Đề xuất ${request.toolName} → ${file}\n  Lý do: ${reason}\n  - ${find}\n  + ${replace}`)
  const rl = createInterface({ input: stdin, output: stderr })
  // stdin đóng (CI, không có terminal) → question không bao giờ resolve, nên nghe thêm "close" và coi là từ chối.
  const answer = await new Promise<string | null>((resolve) => {
    rl.once('close', () => resolve(null))
    rl.question('Áp dụng patch này? (y/N) ').then(resolve, () => resolve(null))
  })
  rl.close()

  if (answer === null) return { approved: false, reason: 'Không có người duyệt (stdin đã đóng)' }
  const approved = /^(y|yes|có|co)$/i.test(answer.trim())
  return approved ? { approved } : { approved, reason: 'Người dùng từ chối' }
}

const result = await runQaAgent({
  root,
  model: mock ? createMockQaModel() : resolveModelFromEnv(),
  prompt: `Audit thư mục "${target}" (bỏ qua node_modules, dist, fixtures) rồi đề xuất patch sửa lỗi a11y.`,
  approve: askApproval,
})
console.log(result.text)
console.error(
  `\n[qa-agent] ${result.stepsUsed}/${MAX_AGENT_STEPS} bước, dừng vì: ${result.stoppedBy}, ` +
    `${result.approvals.filter((item) => item.approved).length}/${result.approvals.length} patch được duyệt`,
)
