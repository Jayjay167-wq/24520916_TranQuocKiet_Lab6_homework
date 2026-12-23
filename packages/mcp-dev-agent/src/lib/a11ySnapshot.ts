import type { Page } from 'playwright'

/** Một node của accessibility tree, theo thứ tự đọc của trang. */
export type A11yNode = {
  role: string
  name: string
  /** Chromium lấy tên từ đâu: 'relatedElement' (label), 'attribute' (aria-label, title), 'placeholder', 'contents'… */
  nameSource: string | null
  /** Cấp heading (1–6), node khác là null. */
  level: number | null
  /** Thẻ mở của phần tử, cắt ngắn. */
  snippet: string
}

/** Role riêng của Chromium cho ô ngày/giờ (không có trong ARIA). */
const DATE_ROLES: ReadonlySet<string> = new Set(['Date', 'DateTime', 'InputTime'])

export const INPUT_ROLES: ReadonlySet<string> = new Set([
  ...DATE_ROLES,
  'ColorWell',
  'textbox',
  'searchbox',
  'combobox',
  'listbox',
  'checkbox',
  'radio',
  'switch',
  'slider',
  'spinbutton',
])

const AUDITED_ROLES: ReadonlySet<string> = new Set([...INPUT_ROLES, 'button', 'heading'])
const MAX_SNIPPET = 160

/** Lấy riêng thẻ mở, không cắt nhầm ở dấu ">" nằm trong giá trị thuộc tính. */
function openingTag(html: string): string {
  const tag = (/^<(?:"[^"]*"|'[^']*'|[^'">])*>/.exec(html)?.[0] ?? html).replace(/\s+/g, ' ')
  return tag.length > MAX_SNIPPET ? `${tag.slice(0, MAX_SNIPPET - 1)}…` : tag
}

/**
 * Lệch slide 31: `page.accessibility.snapshot()` đã bị gỡ khỏi Playwright (page.accessibility là undefined).
 * Ở đây gọi thẳng lệnh CDP mà hàm đó từng dùng bên trong: Accessibility.getFullAXTree. Không dùng
 * locator.ariaSnapshot() vì YAML của nó không cho biết tên lấy từ label hay chỉ từ placeholder.
 *
 * Phần tử ẩn (display:none, hidden, aria-hidden) không có trong cây, đúng như screen reader thấy.
 * Giới hạn: chỉ frame chính, không đi vào iframe.
 */
export async function captureA11yTree(page: Page): Promise<A11yNode[]> {
  const cdp = await page.context().newCDPSession(page)
  const { nodes } = await cdp.send('Accessibility.getFullAXTree')
  const byId = new Map(nodes.map((node) => [node.nodeId, node]))
  const result: A11yNode[] = []

  // CDP trả node theo từng tầng; duyệt theo childIds để ra thứ tự đọc (cần cho heading).
  const stack = nodes.filter((node) => !node.parentId)
  for (let node = stack.pop(); node; node = stack.pop()) {
    const role = String(node.role?.value ?? '')
    // Bên trong <input type="date"> là các ô con do trình duyệt tự vẽ, không phải code của trang.
    if (!DATE_ROLES.has(role)) {
      for (const id of [...(node.childIds ?? [])].reverse()) {
        const child = byId.get(id)
        if (child) stack.push(child)
      }
    }
    if (node.ignored || !AUDITED_ROLES.has(role) || node.backendDOMNodeId === undefined) continue

    const { outerHTML } = await cdp.send('DOM.getOuterHTML', { backendNodeId: node.backendDOMNodeId })
    const level: unknown = node.properties?.find((property) => property.name === 'level')?.value.value
    const winner = node.name?.sources?.find((source) => (source.value ?? source.nativeSourceValue) && !source.superseded)
    result.push({
      role,
      name: String(node.name?.value ?? '').trim(),
      nameSource: winner?.type ?? null,
      level: typeof level === 'number' ? level : null,
      snippet: openingTag(outerHTML),
    })
  }

  await cdp.detach()
  return result
}
