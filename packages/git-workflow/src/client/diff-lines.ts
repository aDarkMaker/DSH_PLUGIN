export type DiffDisplayKind = 'add' | 'del' | 'context' | 'hunk'

export interface DiffDisplayLine {
  readonly kind: DiffDisplayKind
  readonly oldLine: number | null
  readonly newLine: number | null
  readonly text: string
}

export function parseDiffLines(text: string): DiffDisplayLine[] {
  const lines: DiffDisplayLine[] = []
  let oldLine = 0
  let newLine = 0
  let inHunk = false
  const rawLines = text.endsWith('\n') ? text.slice(0, -1).split('\n') : text.split('\n')
  for (const raw of rawLines) {
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw)
    if (hunk !== null) {
      oldLine = Number(hunk[1])
      newLine = Number(hunk[2])
      inHunk = true
      lines.push({ kind: 'hunk', oldLine: null, newLine: null, text: raw })
      continue
    }
    if (!inHunk) continue
    if (raw === '\\ No newline at end of file') continue
    if (raw.startsWith('+')) {
      lines.push({ kind: 'add', oldLine: null, newLine, text: raw.slice(1) })
      newLine += 1
      continue
    }
    if (raw.startsWith('-')) {
      lines.push({ kind: 'del', oldLine, newLine: null, text: raw.slice(1) })
      oldLine += 1
      continue
    }
    if (raw.startsWith(' ')) {
      lines.push({ kind: 'context', oldLine, newLine, text: raw.slice(1) })
      oldLine += 1
      newLine += 1
      continue
    }
  }
  return lines
}
