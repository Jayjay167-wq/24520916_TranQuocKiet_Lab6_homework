import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const REPO_ROOT = path.resolve(PACKAGE_ROOT, '../..')
/** Mọi thư mục fixture cố ý chứa lỗi trong repo, bỏ qua khi quét source thật. */
export const FIXTURE_DIRS = ['packages/mcp-audit-server/fixtures', 'packages/mcp-dev-agent/fixtures']
