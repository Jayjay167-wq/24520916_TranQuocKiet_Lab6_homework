import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { applyPatchToFile } from '../agent/patch.js'
import { copyFixture } from './helpers.js'

let root = ''
let cleanup: () => Promise<void> = async () => {}

beforeEach(async () => {
  ;({ root, cleanup } = await copyFixture())
})
afterEach(() => cleanup())

const patch = (overrides: Partial<Parameters<typeof applyPatchToFile>[1]>) => ({
  file: 'src/LikeBadge.tsx',
  find: '<div className="like-badge__icon"',
  replace: '<button type="button" className="like-badge__icon"',
  reason: 'test patch',
  ...overrides,
})

describe('applyPatchToFile', () => {
  it('thay đúng một đoạn duy nhất', async () => {
    const result = await applyPatchToFile(root, patch({}))
    const text = await readFile(path.join(root, 'src/LikeBadge.tsx'), 'utf8')

    expect(result.applied).toBe(true)
    expect(text).toContain('<button type="button" className="like-badge__icon"')
  })

  it('từ chối khi find không duy nhất', async () => {
    const result = await applyPatchToFile(root, patch({ find: '<button type="button"' }))
    expect(result).toEqual(expect.objectContaining({ applied: false }))
    expect(result.message).toContain('cần đúng 1')
  })

  it('từ chối đường dẫn ra ngoài root', async () => {
    const result = await applyPatchToFile(root, patch({ file: '../../etc/hosts' }))
    expect(result.applied).toBe(false)
  })

  it('không bao giờ sửa file .env', async () => {
    await writeFile(path.join(root, '.env'), 'API_SECRET=abc\n')
    const result = await applyPatchToFile(root, patch({ file: '.env', find: 'abc', replace: 'xyz' }))

    expect(result.applied).toBe(false)
    expect(await readFile(path.join(root, '.env'), 'utf8')).toBe('API_SECRET=abc\n')
  })
})
