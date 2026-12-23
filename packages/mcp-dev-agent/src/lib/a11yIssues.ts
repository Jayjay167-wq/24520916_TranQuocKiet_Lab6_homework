import ts from 'typescript'
import type { WcagViolation } from '../tools/auditWcagRoute.js'

export type A11yRule = WcagViolation['rule'] | 'clickable-non-interactive'
export type Edit = { start: number; end: number; text: string }
/** Sửa được → edits; cần người quyết định → lý do. */
export type FixPlan = { edits: Edit[]; description: string } | { reason: string }

export type A11yIssue = {
  rule: A11yRule
  line: number
  /** Thẻ mở trong source, gộp khoảng trắng. */
  snippet: string
  tag: string
  attributes: ReadonlyMap<string, Attribute>
  hasSpread: boolean
  /** false khi chỉ đọc source thì chưa kết luận được (component con, {...props}): cần vi phạm từ trang thật xác nhận. */
  certain: boolean
  fix: (label?: string) => FixPlan
}

type Attribute = { node: ts.JsxAttribute; /** null khi là biểu thức động */ value: string | null }
type Opening = ts.JsxOpeningElement | ts.JsxSelfClosingElement
type Element = ts.JsxElement | ts.JsxSelfClosingElement
type Readable = 'yes' | 'no' | 'unknown'

/** <input> dạng nút hoặc ẩn thì không cần label. */
const UNLABELLED_INPUT_TYPES = new Set(['hidden', 'submit', 'reset', 'button', 'image'])
const FORM_CONTROLS = new Set(['input', 'select', 'textarea'])
/** Không được nằm trong <button>: phần tử tương tác khác và phần tử khối. */
const NOT_ALLOWED_IN_BUTTON = new Set(
  'a button input select textarea label details iframe audio video form div p ul ol li dl table section article header footer nav main aside h1 h2 h3 h4 h5 h6 hr pre blockquote fieldset figure'.split(' '),
)
const DOM_NAMES: Record<string, string> = { classname: 'class', htmlfor: 'for', defaultvalue: 'value', defaultchecked: 'checked' }

function staticValue(node: ts.JsxAttribute): string | null {
  const init = node.initializer
  if (!init) return 'true'
  if (ts.isStringLiteral(init)) return init.text
  if (!ts.isJsxExpression(init) || !init.expression) return null
  const { expression } = init
  if (ts.isStringLiteralLike(expression) || ts.isNumericLiteral(expression)) return expression.text
  if (expression.kind === ts.SyntaxKind.TrueKeyword) return 'true'
  if (expression.kind === ts.SyntaxKind.FalseKeyword) return 'false'
  return null
}

function openingOf(element: Element): Opening {
  return ts.isJsxElement(element) ? element.openingElement : element
}

function readAttributes(opening: Opening) {
  const attributes = new Map<string, Attribute>()
  let hasSpread = false
  for (const node of opening.attributes.properties) {
    if (ts.isJsxSpreadAttribute(node)) {
      hasSpread = true
      continue
    }
    const name = node.name.getText().toLowerCase()
    attributes.set(DOM_NAMES[name] ?? name, { node, value: staticValue(node) })
  }
  return { attributes, hasSpread }
}

/** Có thuộc tính với giá trị khác rỗng (biểu thức động coi như có). */
function isFilled(attribute: Attribute | undefined): boolean {
  return attribute !== undefined && (attribute.value === null || attribute.value.trim() !== '')
}
const hasNameAttribute = (attributes: ReadonlyMap<string, Attribute>) =>
  ['aria-label', 'aria-labelledby', 'title'].some((name) => isFilled(attributes.get(name)))
const isHidden = (attributes: ReadonlyMap<string, Attribute>) =>
  attributes.get('aria-hidden')?.value === 'true' || attributes.get('hidden')?.value === 'true'

/** Screen reader có đọc được chữ gì trong các node con không. */
function readableText(children: readonly ts.JsxChild[]): Readable {
  let result: Readable = 'no'
  for (const child of children) {
    const readable = readableChild(child)
    if (readable === 'yes') return 'yes'
    if (readable === 'unknown') result = 'unknown'
  }
  return result
}

function readableChild(child: ts.JsxChild): Readable {
  if (ts.isJsxText(child)) return child.text.trim() === '' ? 'no' : 'yes'
  if (ts.isJsxFragment(child)) return readableText(child.children)
  if (ts.isJsxExpression(child)) {
    if (!child.expression) return 'no' // {/* comment */}
    if (ts.isStringLiteralLike(child.expression)) return child.expression.text.trim() === '' ? 'no' : 'yes'
    return 'unknown'
  }
  const opening = openingOf(child)
  const tag = opening.tagName.getText()
  const { attributes } = readAttributes(opening)
  if (isHidden(attributes)) return 'no'
  if (tag === 'img') return attributes.get('alt')?.value === null ? 'unknown' : isFilled(attributes.get('alt')) ? 'yes' : 'no'
  if (isFilled(attributes.get('aria-label'))) return 'yes'
  if (!/^[a-z]/.test(tag)) return 'unknown'
  return ts.isJsxElement(child) ? readableText(child.children) : 'no'
}

/** fullName → "Full name", post-title → "Post title". */
function humanize(name: string): string {
  const words = name.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/[-_.]+/g, ' ').trim().toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** onClick={onLike} hoặc {() => handleShare()} → "Like", "Share". Không theo quy ước đặt tên thì không đoán. */
function labelFromHandler(handler: ts.JsxAttribute | undefined): string | null {
  const init = handler?.initializer
  let expression = init && ts.isJsxExpression(init) ? init.expression : undefined
  if (expression && ts.isArrowFunction(expression) && !ts.isBlock(expression.body)) expression = expression.body
  if (expression && ts.isVoidExpression(expression)) expression = expression.expression
  if (expression && ts.isCallExpression(expression)) expression = expression.expression
  if (expression && ts.isPropertyAccessExpression(expression)) expression = expression.name
  const name = expression && ts.isIdentifier(expression) ? /^(?:on|handle)([A-Z]\w*)$/.exec(expression.text)?.[1] : undefined
  return name ? humanize(name) : null
}

function labelFromField(attributes: ReadonlyMap<string, Attribute>): string | null {
  const placeholder = attributes.get('placeholder')?.value?.trim()
  if (placeholder) return placeholder
  const name = attributes.get('name')?.value ?? attributes.get('id')?.value
  return name && /^[a-z][a-z-_]{2,}$/i.test(name) ? humanize(name) : null
}

const attributeText = (name: string, value: string) =>
  /["&\\\n{}]/.test(value) ? `${name}={${JSON.stringify(value)}}` : `${name}="${value}"`
const childText = (value: string) => (/[<>&{}]/.test(value) ? `{${JSON.stringify(value)}}` : value)

const NEEDS_LABEL = 'Không đoán được nhãn có nghĩa. Gọi lại kèm violations[].label mô tả hành động hoặc nội dung.'

/** Tìm lỗi a11y trong một file JSX/TSX và cách sửa từng lỗi. Chỉ parse, không chạy code. */
export function findA11yIssues(fileName: string, source: string): A11yIssue[] {
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const eol = source.includes('\r\n') ? '\r\n' : '\n'
  const issues: A11yIssue[] = []

  /** Giá trị id / htmlFor để so khớp, cả khi là biểu thức như {ids.caption}. */
  const reference = (attribute: Attribute | undefined) =>
    attribute && (attribute.value ?? attribute.node.initializer?.getText(file) ?? null)

  const labelTargets = new Set<string>()
  function collectLabels(node: ts.Node) {
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText(file).toLowerCase() === 'label') {
      const target = reference(readAttributes(node).attributes.get('for'))
      if (target) labelTargets.add(target)
    }
    ts.forEachChild(node, collectLabels)
  }
  collectLabels(file)

  /** Chèn thuộc tính ngay sau tên thẻ, theo đúng kiểu xuống dòng của thẻ. */
  function insertAttributes(opening: Opening, texts: string[]): string {
    const first = opening.attributes.properties[0]
    const gap = first ? source.slice(opening.attributes.pos, first.getStart(file)) : ' '
    const separator = /^\s*\n\s*$/.test(gap) ? gap : ' '
    return texts.map((text) => separator + text).join('')
  }

  function setAriaLabel(opening: Opening, attributes: ReadonlyMap<string, Attribute>, label: string): Edit[] {
    const text = attributeText('aria-label', label)
    const existing = attributes.get('aria-label') // có nhưng rỗng
    if (existing) return [{ start: existing.node.getStart(file), end: existing.node.end, text }]
    return [{ start: opening.tagName.end, end: opening.tagName.end, text: insertAttributes(opening, [text]) }]
  }

  function fixField(element: Element, attributes: ReadonlyMap<string, Attribute>, wanted?: string): FixPlan {
    const label = wanted ?? labelFromField(attributes)
    if (!label) return { reason: NEEDS_LABEL }
    const id = attributes.get('id')?.value
    // Label nhìn thấy được tốt hơn aria-label, nhưng cần id cố định và cha cho phép thêm phần tử anh em.
    if (id && (ts.isJsxElement(element.parent) || ts.isJsxFragment(element.parent))) {
      const start = element.getStart(file)
      const indent = /(?:^|\n)([ \t]*)$/.exec(source.slice(0, start))?.[1]
      const text = `<label ${attributeText('htmlFor', id)}>${childText(label)}</label>${indent === undefined ? ' ' : eol + indent}`
      return { edits: [{ start, end: start, text }], description: `Thêm <label> "${label}" nối với #${id}` }
    }
    return { edits: setAriaLabel(openingOf(element), attributes, label), description: `Thêm aria-label "${label}" cho ô nhập` }
  }

  function fixClickable(element: Element, attributes: ReadonlyMap<string, Attribute>, named: boolean, wanted?: string): FixPlan {
    const opening = openingOf(element)
    const role = attributes.get('role')
    if (role && role.value !== 'button') return { reason: `Đang có role="${role.value ?? '…'}", không tự đổi thành button.` }
    if (attributes.has('ref')) return { reason: 'Có ref: kiểu phần tử của ref phải đổi theo, cần sửa tay.' }
    const keyHandler = ['onkeydown', 'onkeyup', 'onkeypress'].find((name) => attributes.has(name))
    if (keyHandler) return { reason: 'Có xử lý phím riêng: <button> tự bắt Enter/Space nên hành động sẽ chạy hai lần, cần sửa tay.' }
    const nested = findNested(element)
    if (nested) return { reason: `Bên trong có <${nested}>, không được đặt trong <button>.` }

    const label = wanted ?? (named ? null : labelFromHandler(attributes.get('onclick')?.node))
    if (!named && !label) return { reason: NEEDS_LABEL }

    const emptyLabel = label ? attributes.get('aria-label') : undefined
    const added = ['type="button"', ...(label && !emptyLabel ? [attributeText('aria-label', label)] : [])]
    const edits: Edit[] = [
      { start: opening.tagName.getStart(file), end: opening.tagName.end, text: `button${insertAttributes(opening, added)}` },
    ]
    if (label && emptyLabel) edits.push(...setAriaLabel(opening, attributes, label))
    // <button> đã có sẵn role và focus.
    for (const name of ['role', 'tabindex']) {
      const attribute = attributes.get(name)
      if (attribute) edits.push({ start: attribute.node.pos, end: attribute.node.end, text: '' })
    }
    if (ts.isJsxElement(element)) {
      const { tagName } = element.closingElement
      edits.push({ start: tagName.getStart(file), end: tagName.end, text: 'button' })
    }
    const suffix = label ? `, aria-label "${label}"` : ''
    return { edits, description: `Đổi <${opening.tagName.getText(file)} onClick> thành <button type="button">${suffix}` }
  }

  function findNested(element: Element): string | null {
    let found: string | null = null
    function visit(node: ts.Node) {
      if (found) return
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const tag = node.tagName.getText(file)
        if (NOT_ALLOWED_IN_BUTTON.has(tag)) found = tag
      }
      ts.forEachChild(node, visit)
    }
    if (ts.isJsxElement(element)) element.children.forEach(visit)
    return found
  }

  function isInsideLabel(node: ts.Node): boolean {
    for (let parent = node.parent; parent; parent = parent.parent) {
      if (ts.isJsxElement(parent) && parent.openingElement.tagName.getText(file).toLowerCase() === 'label') {
        return readableText(parent.children) !== 'no'
      }
    }
    return false
  }

  function inspect(element: Element) {
    const opening = openingOf(element)
    const tag = opening.tagName.getText(file)
    const { attributes, hasSpread } = readAttributes(opening)
    if (isHidden(attributes)) return
    const base = {
      line: file.getLineAndCharacterOfPosition(opening.getStart(file)).line + 1,
      snippet: opening.getText(file).replace(/\s+/g, ' '),
      tag,
      attributes,
      hasSpread,
    }

    if (FORM_CONTROLS.has(tag)) {
      if (tag === 'input' && UNLABELLED_INPUT_TYPES.has(attributes.get('type')?.value ?? '')) return
      const id = attributes.get('id')
      const target = reference(id)
      if (hasNameAttribute(attributes) || (target && labelTargets.has(target)) || isInsideLabel(element)) return
      // id động: label có thể nằm ở component khác.
      const certain = !hasSpread && (!id || id.value !== null)
      issues.push({ ...base, rule: 'input-missing-label', certain, fix: (label) => fixField(element, attributes, label) })
      return
    }

    const text = ts.isJsxElement(element) ? readableText(element.children) : 'no'
    const named = hasNameAttribute(attributes) || text === 'yes'
    const onClick = attributes.get('onclick')
    if ((tag === 'div' || tag === 'span') && onClick) {
      // <div onClick={(e) => e.stopPropagation()}> chỉ chặn sự kiện, không phải nút.
      if (/^\{\s*\(?\w+\)?\s*=>\s*\w+\.stopPropagation\(\)\s*\}$/.test(onClick.node.initializer?.getText(file) ?? '')) return
      issues.push({
        ...base,
        rule: 'clickable-non-interactive',
        certain: !hasSpread,
        fix: (label) => fixClickable(element, attributes, named || (text === 'unknown' && !label), label),
      })
      return
    }

    if ((tag === 'button' || attributes.get('role')?.value === 'button') && !named) {
      issues.push({
        ...base,
        rule: 'button-missing-name',
        certain: !hasSpread && text === 'no',
        fix: (wanted) => {
          const label = wanted ?? labelFromHandler(onClick?.node)
          if (!label) return { reason: NEEDS_LABEL }
          return { edits: setAriaLabel(opening, attributes, label), description: `Thêm aria-label "${label}" cho nút` }
        },
      })
    }
  }

  function visit(node: ts.Node) {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) inspect(node)
    ts.forEachChild(node, visit)
  }
  visit(file)
  return issues
}

type DomTag = { tag: string; attributes: Map<string, string>; truncated: boolean }

/** Đọc thẻ mở từ DOM (snippet của audit_wcag_route). */
function parseDomTag(snippet: string): DomTag | null {
  const truncated = snippet.endsWith('…')
  const text = truncated ? snippet.slice(0, -1).replace(/\s+[^\s=]*(?:="[^"]*)?$/, '') : snippet
  const match = /^<([a-z][\w-]*)([\s\S]*?)\/?>?$/i.exec(text)
  if (!match?.[1]) return null
  const attributes = new Map<string, string>()
  for (const [, name = '', value = ''] of (match[2] ?? '').matchAll(/([^\s=>"'/]+)(?:="([^"]*)")?/g)) {
    attributes.set(name.toLowerCase(), value.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'))
  }
  return { tag: match[1].toLowerCase(), attributes, truncated }
}

/**
 * Lỗi trong source có thể sinh ra phần tử trong snippet không. null = không; số càng lớn càng khớp chặt.
 * Phần tử trên trang không mang tên file, nên phải đối chiếu từng thuộc tính.
 */
export function matchScore(issue: A11yIssue, snippet: string): number | null {
  if (issue.snippet === snippet.replace(/\s+/g, ' ').trim()) return Number.POSITIVE_INFINITY
  const dom = parseDomTag(snippet)
  if (!dom || dom.tag !== issue.tag) return null

  let score = 0
  for (const [name, { value }] of issue.attributes) {
    if (/^on|^(?:key|ref)$/.test(name)) continue
    const actual = dom.attributes.get(name)
    if (value === null || value === 'true' || value === 'false') continue // động hoặc boolean: DOM có thể có hoặc không
    if (actual === undefined && dom.truncated) continue
    if (actual !== value) return null
    score += 1
  }
  if (!issue.hasSpread) {
    for (const name of dom.attributes.keys()) if (!issue.attributes.has(name)) return null
  }
  return score
}
