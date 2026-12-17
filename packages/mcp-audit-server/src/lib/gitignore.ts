import { readFile } from 'node:fs/promises'
import path from 'node:path'

type IgnoreRule = {
  negate: boolean
  dirOnly: boolean
  regex: RegExp
}

function globToRegExp(glob: string): string {
  let out = ''
  for (let i = 0; i < glob.length; i++) {
    const char = glob[i] ?? ''
    if (char === '*') {
      if (glob[i + 1] === '*') {
        out += '.*'
        i++
        if (glob[i + 1] === '/') i++
      } else {
        out += '[^/]*'
      }
    } else if (char === '?') {
      out += '[^/]'
    } else {
      out += char.replace(/[.+^${}()|[\]\\]/g, '\\$&')
    }
  }
  return out
}

/**
 * Parser .gitignore tối giản (đủ cho rule .env): *, **, ?, !, / đầu (neo gốc), / cuối (chỉ thư mục).
 * Không đọc .gitignore lồng trong thư mục con và không xét core.excludesFile.
 */
export function parseGitignore(text: string): IgnoreRule[] {
  const rules: IgnoreRule[] = []
  for (const rawLine of text.split(/\r?\n/)) {
    let line = rawLine.trim()
    if (line === '' || line.startsWith('#')) continue

    const negate = line.startsWith('!')
    if (negate) line = line.slice(1)
    const dirOnly = line.endsWith('/')
    if (dirOnly) line = line.slice(0, -1)

    const anchored = line.startsWith('/') || line.includes('/')
    const body = globToRegExp(line.replace(/^\//, ''))
    const prefix = anchored ? '^' : '^(?:.*/)?'
    rules.push({ negate, dirOnly, regex: new RegExp(`${prefix}${body}$`) })
  }
  return rules
}

function matches(candidate: string, isDir: boolean, rules: readonly IgnoreRule[]): boolean {
  let ignored = false
  for (const rule of rules) {
    if (rule.dirOnly && !isDir) continue
    if (rule.regex.test(candidate)) ignored = !rule.negate // rule sau thắng rule trước
  }
  return ignored
}

/** relativePath dạng posix, tương đối thư mục chứa .gitignore. */
export function isIgnored(relativePath: string, rules: readonly IgnoreRule[]): boolean {
  const segments = relativePath.split('/')
  // Thư mục cha bị ignore thì mọi thứ bên trong bị ignore (git không cho "!" cứu file trong đó).
  for (let depth = 1; depth < segments.length; depth++) {
    if (matches(segments.slice(0, depth).join('/'), true, rules)) return true
  }
  return matches(relativePath, false, rules)
}

export async function loadGitignore(dir: string): Promise<IgnoreRule[] | null> {
  const text = await readFile(path.join(dir, '.gitignore'), 'utf8').catch(() => null)
  return text === null ? null : parseGitignore(text)
}
