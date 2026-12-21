export interface TextRange {
  readonly start: number
  readonly end: number
}

export function fuzzyRanges(text: string, query: string): TextRange[] {
  const needle = query.trim().toLowerCase()
  if (needle === '') return []
  const haystack = text.toLowerCase()
  const ranges: TextRange[] = []
  let cursor = 0
  for (const character of needle) {
    const found = haystack.indexOf(character, cursor)
    if (found < 0) return []
    const previous = ranges[ranges.length - 1]
    if (previous !== undefined && previous.end === found) {
      ranges[ranges.length - 1] = { start: previous.start, end: found + 1 }
    } else {
      ranges.push({ start: found, end: found + 1 })
    }
    cursor = found + 1
  }
  return ranges
}

export function scoreFile(path: string, query: string): number | null {
  const needle = query.trim().toLowerCase()
  if (needle === '') return 0
  const haystack = path.toLowerCase()
  const fileName = haystack.slice(haystack.lastIndexOf('/') + 1)
  const ranges = fuzzyRanges(haystack, needle)
  if (ranges.length === 0) return null
  let score = 0
  let previous = -1
  for (const range of ranges) {
    for (let index = range.start; index < range.end; index += 1) {
      score += 1
      if (index === previous + 1) score += 2
      if (index === 0 || '/._- '.includes(haystack[index - 1] ?? '')) score += 4
      if (index >= haystack.length - fileName.length) score += 3
      previous = index
    }
  }
  if (fileName.startsWith(needle)) score += 24
  else if (fileName.includes(needle)) score += 12
  return score - path.length * 0.01
}

export function orderQuickFiles(paths: readonly string[], recent: readonly string[], limit = 80): string[] {
  const available = new Set(paths)
  const ordered = recent.filter((path, index) => available.has(path) && recent.indexOf(path) === index)
  const seen = new Set(ordered)
  const rest = paths.filter(path => !seen.has(path)).sort((left, right) => left.localeCompare(right))
  return [...ordered, ...rest].slice(0, limit)
}
