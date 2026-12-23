import { cp, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const REPO_ROOT = path.resolve(PACKAGE_ROOT, '../..')
export const FIXTURE_DIR = 'fixtures/leaky-app'
/** Mọi thư mục fixture cố ý chứa lỗi trong repo, bỏ qua khi quét source thật. */
export const FIXTURE_DIRS = ['packages/mcp-audit-server/fixtures', 'packages/mcp-dev-agent/fixtures']

/** Bản sao fixture trong thư mục tạm để test ghi file (applyPatch) không đụng repo. */
export async function copyFixture(): Promise<{ root: string; cleanup: () => Promise<void> }> {
  const root = await mkdtemp(path.join(tmpdir(), 'lab6-fixture-'))
  await cp(path.join(PACKAGE_ROOT, FIXTURE_DIR), root, { recursive: true })
  return { root, cleanup: () => rm(root, { recursive: true, force: true }) }
}
