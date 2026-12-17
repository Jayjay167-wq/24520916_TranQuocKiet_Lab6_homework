import { cp, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const REPO_ROOT = path.resolve(PACKAGE_ROOT, '../..')
export const FIXTURE_DIR = 'fixtures/leaky-app'

/** Bản sao fixture trong thư mục tạm để test ghi file (applyPatch) không đụng repo. */
export async function copyFixture(): Promise<{ root: string; cleanup: () => Promise<void> }> {
  const root = await mkdtemp(path.join(tmpdir(), 'lab6-fixture-'))
  await cp(path.join(PACKAGE_ROOT, FIXTURE_DIR), root, { recursive: true })
  return { root, cleanup: () => rm(root, { recursive: true, force: true }) }
}
