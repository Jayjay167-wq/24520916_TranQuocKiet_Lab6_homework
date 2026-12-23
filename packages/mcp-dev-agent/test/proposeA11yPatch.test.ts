import { applyPatch, parsePatch } from 'diff'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { applyA11yPatch, planA11yPatch } from '../src/lib/a11yPatch.js'
import { findA11yIssues } from '../src/lib/a11yIssues.js'
import { REPO_ROOT } from './helpers.js'

let root = ''
beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'lab6-patch-'))
})
afterEach(() => rm(root, { recursive: true, force: true }))

async function write(file: string, content: string) {
  await mkdir(path.dirname(path.join(root, file)), { recursive: true })
  await writeFile(path.join(root, file), content)
}
const read = (file: string) => readFile(path.join(root, file), 'utf8')
const component = (jsx: string) => `export const View = () => (\n  <main>\n    ${jsx}\n  </main>\n)\n`

/** Đề xuất cho một đoạn JSX, trả về phần JSX sau khi sửa hoặc lý do không sửa được. */
async function fix(jsx: string) {
  await write('View.tsx', component(jsx))
  const plan = await planA11yPatch(root, { file: 'View.tsx' })
  return plan.changes[0]?.after ?? plan.unresolved[0]?.reason ?? 'không có lỗi'
}

describe('sửa từ đường dẫn file', () => {
  it.each([
    [
      'div onClick → button, bỏ role và tabIndex thừa',
      '<div className="x" role="button" tabIndex={0} onClick={() => open()}>Mở</div>',
      '<button type="button" className="x" onClick={() => open()}>Mở</button>',
    ],
    ['span chỉ có icon → button kèm nhãn từ handler', '<span onClick={onLike}><svg /></span>', '<button type="button" aria-label="Like" onClick={onLike}><svg /></button>'],
    ['nút chỉ có icon', '<button onClick={handleShare}><i aria-hidden="true">↗</i></button>', '<button aria-label="Share" onClick={handleShare}><i aria-hidden="true">↗</i></button>'],
    ['aria-label rỗng được thay, không thêm trùng', '<button aria-label="" onClick={onSave} />', '<button aria-label="Save" onClick={onSave} />'],
    ['ô nhập có id → label nhìn thấy được', '<input id="email" />', '<label htmlFor="email">Email</label>\n    <input id="email" />'],
    ['ô nhập không id → aria-label từ placeholder', '<textarea placeholder="Mô tả" />', '<textarea aria-label="Mô tả" placeholder="Mô tả" />'],
    ['nhãn có dấu nháy vẫn hợp cú pháp', `<input placeholder='Tìm "abc"' />`, `<input aria-label={"Tìm \\"abc\\""} placeholder='Tìm "abc"' />`],
  ])('%s', async (_label, before, after) => {
    expect(await fix(before)).toBe(component(after))
  })

  it.each([
    ['nút đã có chữ', '<button onClick={onSave}>Lưu</button>'],
    ['chữ động', '<button onClick={onSave}>{text}</button>'],
    ['icon là component, chưa chắc thiếu tên', '<button onClick={onSave}><Icon /></button>'],
    ['label bọc ngoài', '<label>Email <input /></label>'],
    ['label nối bằng biểu thức', '<label htmlFor={ids.email}>Email</label><input id={ids.email} />'],
    ['input ẩn', '<input type="hidden" name="x" />'],
    ['thuộc tính spread', '<input {...field} />'],
    ['div chỉ chặn sự kiện', '<div onClick={(event) => event.stopPropagation()}>x</div>'],
  ])('không đụng tới: %s', async (_label, jsx) => {
    expect(await fix(jsx)).toBe('không có lỗi')
  })

  it.each([
    ['chứa nút khác', '<div onClick={onOpen}>a <button>b</button></div>', '<button>'],
    ['có xử lý phím riêng', '<div onClick={onOpen} onKeyDown={onKey}>a</div>', 'hai lần'],
    ['không đoán được nhãn', '<button onClick={() => x()} />', 'violations[].label'],
  ])('để người quyết định: %s', async (_label, jsx, reason) => {
    expect(await fix(jsx)).toContain(reason)
  })
})

describe('sửa từ vi phạm của audit_wcag_route', () => {
  it('tìm đúng phần tử trong nhiều file nhờ đối chiếu thuộc tính, dùng nhãn được truyền vào', async () => {
    await write('a.tsx', component('<button type="button" className="like"><Icon /></button>'))
    await write('b.tsx', component('<button type="button" className="share"><Icon /></button>'))
    const plan = await planA11yPatch(root, {
      violations: [{ rule: 'button-missing-name', snippet: '<button type="button" class="share">', label: 'Chia sẻ' }],
    })

    expect(plan.changes.map(({ relativePath }) => relativePath)).toEqual(['b.tsx'])
    expect(plan.diff).toContain('+    <button aria-label="Chia sẻ" type="button" className="share">')
  })

  it('khớp nhiều chỗ, không tìm thấy, heading → không đoán bừa, nêu lý do', async () => {
    await write('a.tsx', component('<button /><button />'))
    const plan = await planA11yPatch(root, {
      violations: [
        { rule: 'button-missing-name', snippet: '<button>', label: 'x' },
        { rule: 'input-missing-label', snippet: '<input name="q">' },
        { rule: 'heading-level-skipped', snippet: '<h4>' },
      ],
    })

    expect(plan.diff).toBe('')
    expect(plan.unresolved.map(({ reason }) => reason)).toEqual([
      expect.stringContaining('a.tsx:3, a.tsx:3'),
      expect.stringContaining('Không tìm thấy'),
      expect.stringContaining('cần người quyết định'),
    ])
  })

  it('danh sách .map() cho nhiều vi phạm giống nhau → chỉ sửa một lần', async () => {
    await write('a.tsx', component('{items.map((item) => <button key={item} className="del" />)}'))
    const violation = { rule: 'button-missing-name' as const, snippet: '<button class="del">', label: 'Xóa' }
    const plan = await planA11yPatch(root, { violations: [violation, violation] })
    expect(plan.fixes).toHaveLength(1)
  })
})

describe('unified diff và ghi file', () => {
  it.each([
    ['LF', '\n'],
    ['CRLF (Windows)', '\r\n'],
  ])('%s: áp diff lên bản gốc ra đúng file được ghi, giữ nguyên kiểu xuống dòng', async (_label, eol) => {
    const original = component('<input id="email" />\n    <div onClick={onOpen}>Mở</div>').replaceAll('\n', eol)
    await write('src/View.tsx', original)
    const plan = await planA11yPatch(root, { file: 'src/View.tsx' })
    expect(await read('src/View.tsx')).toBe(original) // lập kế hoạch không ghi gì

    await applyA11yPatch(root, plan)
    const written = await read('src/View.tsx')
    expect(applyPatch(original, plan.diff, { autoConvertLineEndings: false })).toBe(written)
    expect(parsePatch(plan.diff)[0]).toMatchObject({ oldFileName: 'a/src/View.tsx', newFileName: 'b/src/View.tsx' })
    expect(written.split('\n').slice(0, -1).every((line) => line.endsWith('\r') === (eol === '\r\n'))).toBe(true)
    expect(findA11yIssues('View.tsx', written)).toEqual([])
  })

  it('file đổi trong lúc chờ duyệt → từ chối, không ghi đè', async () => {
    await write('View.tsx', component('<input id="email" />'))
    const plan = await planA11yPatch(root, { file: 'View.tsx' })
    await write('View.tsx', '// người dùng vừa sửa\n')

    await expect(applyA11yPatch(root, plan)).rejects.toThrow('đã đổi')
    expect(await read('View.tsx')).toBe('// người dùng vừa sửa\n')
  })

  it.each(['../ngoai.tsx', '.env', 'node_modules/a/x.tsx', 'khong-co.tsx', 'data.json'])('từ chối %s', async (file) => {
    await expect(planA11yPatch(root, { file })).rejects.toThrow()
  })

  // Tạo symlink trên Windows cần quyền admin.
  it.skipIf(process.platform === 'win32')('từ chối symlink trỏ ra ngoài root', async () => {
    const outside = await mkdtemp(path.join(tmpdir(), 'lab6-ngoai-'))
    await writeFile(path.join(outside, 'x.tsx'), component('<input id="email" />'))
    await symlink(outside, path.join(root, 'link'))
    await expect(planA11yPatch(root, { file: 'link/x.tsx' })).rejects.toThrow('nằm ngoài')
    await rm(outside, { recursive: true })
  })
})

it('source thật của apps/web không có gì phải sửa', async () => {
  const files = ['App', 'components/AuthDialog', 'components/EvidencePostCard', 'components/EvidenceUploadForm', 'components/MediaUpload', 'components/StoriesCarousel']
  for (const file of files) {
    const plan = await planA11yPatch(REPO_ROOT, { file: `apps/web/src/${file}.tsx` })
    expect(plan.fixes, file).toEqual([])
    expect(plan.unresolved, file).toEqual([])
  }
})
