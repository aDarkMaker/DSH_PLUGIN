export interface DraftReferenceView {
  readonly source: string
  readonly ref: string
  readonly offset: number
  readonly length: number
  readonly label: string
  readonly appearance?: 'session' | 'file' | 'folder'
  readonly clipboardText: string
  readonly invalid?: boolean
}

export interface EditableOccurrence extends DraftReferenceView {
  readonly occurrenceId: number
}

function shiftedOffset(previous: string, next: string, offset: number, length: number): number | undefined {
  let prefix = 0
  while (prefix < previous.length && prefix < next.length && previous[prefix] === next[prefix]) prefix += 1
  let suffix = 0
  const maxSuffix = Math.min(previous.length - prefix, next.length - prefix)
  while (suffix < maxSuffix
    && previous[previous.length - 1 - suffix] === next[next.length - 1 - suffix]) suffix += 1
  if (offset + length <= prefix) return offset
  if (offset >= previous.length - suffix) return offset + next.length - previous.length
  return undefined
}

export function referencesAfterEdit(
  previous: string,
  next: string,
  occurrences: readonly EditableOccurrence[],
): DraftReferenceView[] {
  const references: DraftReferenceView[] = []
  for (const occurrence of occurrences) {
    const offset = shiftedOffset(previous, next, occurrence.offset, occurrence.length)
    if (offset === undefined || next.slice(offset, offset + occurrence.length) !== occurrence.clipboardText) continue
    const reference: DraftReferenceView = {
      source: occurrence.source,
      ref: occurrence.ref,
      offset,
      length: occurrence.length,
      label: occurrence.label,
      clipboardText: occurrence.clipboardText,
      ...(occurrence.appearance === undefined ? {} : { appearance: occurrence.appearance }),
      ...(occurrence.invalid === undefined ? {} : { invalid: occurrence.invalid }),
    }
    references.push(reference)
  }
  return references.sort((a, b) => a.offset - b.offset)
}
