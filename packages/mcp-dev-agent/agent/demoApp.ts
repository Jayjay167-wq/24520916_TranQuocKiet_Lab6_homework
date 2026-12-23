import { cp, mkdtemp, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, preview } from 'vite'

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)
const packageDir = (name: string) => path.dirname(require.resolve(`${name}/package.json`))

export type DemoApp = {
  /** Bản sao fixture trong thư mục tạm: duyệt patch cũng không đụng repo. */
  root: string
  /** Build source hiện tại rồi chạy; gọi lại sau khi patch để có trang mới. */
  serve: () => Promise<{ url: string; close: () => Promise<void> }>
  cleanup: () => Promise<void>
}

/** App React nhỏ cố ý sai a11y, dùng cho test và chế độ --mock. */
export async function createDemoApp(): Promise<DemoApp> {
  const root = await mkdtemp(path.join(tmpdir(), 'lab6-dev-agent-'))
  await cp(path.join(PACKAGE_ROOT, 'fixtures/a11y-app'), root, { recursive: true })

  const config = {
    root,
    configFile: false,
    logLevel: 'silent',
    esbuild: { jsx: 'automatic' },
    // Thư mục tạm không có node_modules.
    resolve: { alias: { react: packageDir('react'), 'react-dom': packageDir('react-dom') } },
  } as const

  return {
    root,
    serve: async () => {
      await build(config)
      const server = await preview({ ...config, preview: { port: 0, host: '127.0.0.1' } })
      const address = server.httpServer.address()
      if (!address || typeof address === 'string') throw new Error('Không lấy được cổng của trang demo')
      return { url: `http://127.0.0.1:${address.port}/`, close: () => server.close() }
    },
    cleanup: () => rm(root, { recursive: true, force: true }),
  }
}
