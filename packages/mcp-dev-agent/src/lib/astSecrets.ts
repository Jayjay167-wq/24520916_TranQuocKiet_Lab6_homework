import ts from 'typescript'
import { maskSecret, PLACEHOLDER_HINTS, SECRET_DETECTORS } from '../../../mcp-audit-server/src/audits/envLeaks.js'

export type AstFinding = {
  rule: 'hardcoded-secret' | 'unmasked-token'
  detector: string
  line: number
  evidence: string
  message: string
}

const SENSITIVE_NAME = /(?:secret|password|passwd|token|api_?key|private_?key|credentials?)$/i
const LOGGER_NAME = /^(?:console|log|logger)$/i
const AUTH_HEADER = /^(?:Bearer|Basic)\s+(\S{16,})$/i
// Mẫu có định dạng riêng (AKIA…, sk-…, PEM…). generic-secret dựa vào tên biến nên ở đây AST tự xét tên.
const FORMAT_DETECTORS = SECRET_DETECTORS.filter((detector) => detector.id !== 'generic-secret')

export function isSensitiveName(name: string): boolean {
  return SENSITIVE_NAME.test(name)
}

/** Đủ dài, không có khoảng trắng, có cả chữ lẫn số và không phải giá trị mẫu. */
export function looksLikeSecret(value: string): boolean {
  return value.length >= 12 && !/\s/.test(value) && /[a-z]/i.test(value) && /\d/.test(value) && !PLACEHOLDER_HINTS.test(value)
}

function unwrap(node: ts.Expression): ts.Expression {
  while (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isNonNullExpression(node)) {
    node = node.expression
  }
  return node
}

/** Tính giá trị chuỗi hằng, kể cả khi bị cắt nhỏ: 'AKIA' + 'XXXX', `${'a'}b`. Có phần động → null. */
function foldString(expression: ts.Expression): string | null {
  const node = unwrap(expression)
  if (ts.isStringLiteralLike(node)) return node.text
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const left = foldString(node.left)
    const right = left === null ? null : foldString(node.right)
    return left === null || right === null ? null : left + right
  }
  if (ts.isTemplateExpression(node)) {
    let text = node.head.text
    for (const span of node.templateSpans) {
      const value = foldString(span.expression)
      if (value === null) return null
      text += value + span.literal.text
    }
    return text
  }
  return null
}

function isFallbackOperator(kind: ts.SyntaxKind): boolean {
  return kind === ts.SyntaxKind.QuestionQuestionToken || kind === ts.SyntaxKind.BarBarToken
}

function nameOf(node: ts.Node | undefined): string | null {
  if (!node) return null
  if (ts.isIdentifier(node) || ts.isPrivateIdentifier(node) || ts.isStringLiteralLike(node)) return node.text
  if (ts.isPropertyAccessExpression(node)) return node.name.text
  if (ts.isElementAccessExpression(node)) return nameOf(node.argumentExpression)
  return null
}

/** Cặp (tên, giá trị khởi tạo) của mọi dạng gán: const, thuộc tính object/class, tham số mặc định, `a.b = …`, JSX. */
function assignmentOf(node: ts.Node): { name: string | null; value: ts.Expression } | null {
  if (
    (ts.isVariableDeclaration(node) || ts.isPropertyAssignment(node) || ts.isPropertyDeclaration(node) || ts.isParameter(node)) &&
    node.initializer
  ) {
    return { name: nameOf(node.name), value: node.initializer }
  }
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
    return { name: nameOf(node.left), value: node.right }
  }
  if (ts.isJsxAttribute(node) && node.initializer) {
    const value = ts.isJsxExpression(node.initializer) ? node.initializer.expression : node.initializer
    return value && ts.isExpression(value) ? { name: nameOf(node.name), value } : null
  }
  return null
}

function scriptKindOf(fileName: string): ts.ScriptKind {
  return /\.[jt]sx$/.test(fileName) ? ts.ScriptKind.TSX : /\.[cm]?js$/.test(fileName) ? ts.ScriptKind.JSX : ts.ScriptKind.TS
}

/** Phân tích AST một file JS/TS để bắt những gì regex theo dòng bỏ sót. Chỉ parse, không chạy code. */
export function scanSourceAst(fileName: string, source: string): AstFinding[] {
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, scriptKindOf(fileName))
  const findings: AstFinding[] = []

  function report(node: ts.Node, finding: Omit<AstFinding, 'line'>) {
    findings.push({ ...finding, line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1 })
  }
  const hardcoded = (node: ts.Node, detector: string, value: string, what: string) =>
    report(node, {
      rule: 'hardcoded-secret',
      detector,
      evidence: maskSecret(value),
      message: `${what} Chuyển vào env server và thu hồi (rotate) key này.`,
    })

  function checkConstant(node: ts.Node, value: string) {
    for (const detector of FORMAT_DETECTORS) {
      const match = new RegExp(detector.regex.source, detector.regex.flags.replace('g', '')).exec(value)
      const secret = match?.[detector.valueGroup ?? 0]
      if (!secret || (detector.skipPlaceholders && PLACEHOLDER_HINTS.test(secret))) continue
      hardcoded(node, detector.id, secret, `${detector.label} nằm cứng trong source (kể cả khi cắt thành nhiều chuỗi).`)
      return
    }
    const token = AUTH_HEADER.exec(value)?.[1]
    if (token && !PLACEHOLDER_HINTS.test(token)) {
      hardcoded(node, 'authorization-header', token, 'Header Authorization có token viết cứng.')
    }
  }

  function checkLogged(argument: ts.Expression) {
    const node = unwrap(argument)
    if (ts.isTemplateExpression(node)) {
      for (const span of node.templateSpans) checkLogged(span.expression)
      return
    }
    if (ts.isBinaryExpression(node)) {
      checkLogged(node.left)
      checkLogged(node.right)
      return
    }
    // Chỉ xét biến/thuộc tính đưa thẳng vào log; đã bọc trong hàm (mask(token)) thì coi như đã xử lý.
    if (!ts.isIdentifier(node) && !ts.isPropertyAccessExpression(node) && !ts.isElementAccessExpression(node)) return
    const name = nameOf(node)
    if (!name || !isSensitiveName(name)) return
    report(node, {
      rule: 'unmasked-token',
      detector: 'logged-secret',
      evidence: name,
      message: `"${name}" được ghi ra log mà chưa che. Bỏ khỏi log hoặc chỉ in vài ký tự đầu.`,
    })
  }

  function visit(node: ts.Node) {
    const assignment = assignmentOf(node)
    if (assignment?.name && isSensitiveName(assignment.name)) {
      const value = foldString(assignment.value)
      if (value !== null && looksLikeSecret(value)) {
        hardcoded(node, 'sensitive-assignment', value, `"${assignment.name}" được gán chuỗi cứng.`)
      }
    }

    // process.env.API_SECRET ?? 'giá-trị-thật': nhìn như đọc env nhưng secret vẫn nằm trong bundle.
    if (ts.isBinaryExpression(node) && isFallbackOperator(node.operatorToken.kind)) {
      const name = nameOf(unwrap(node.left))
      const value = foldString(node.right)
      if (name && isSensitiveName(name) && value !== null && looksLikeSecret(value)) {
        hardcoded(node, 'env-fallback', value, `Giá trị dự phòng của "${name}" là secret viết cứng.`)
      }
    }

    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const target = nameOf(node.expression.expression)
      if (target && LOGGER_NAME.test(target)) node.arguments.forEach(checkLogged)
    }

    if (ts.isExpression(node)) {
      const value = foldString(node)
      if (value !== null) {
        checkConstant(node, value)
        return // chuỗi đã gộp xong, không xét lại từng mảnh con
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(file)
  return findings
}
