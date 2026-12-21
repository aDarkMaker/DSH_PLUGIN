import type { Range } from '@codemirror/state'
import type { Decoration, DecorationSet, EditorView, ViewUpdate } from '@codemirror/view'
import { registerIdeEditorContribution, type IdeEditorExtensionContext } from '../../../ide/src/client/editor-extension-api.ts'

const INDENT_LEVELS = 4

interface SyntaxNodeLike {
  readonly type: { readonly name: string }
  readonly parent: SyntaxNodeLike | null
}

export interface IndentSegment {
  readonly from: number
  readonly to: number
  readonly level: number
  readonly misaligned?: boolean
}

export function indentSegments(text: string, tabSize: number): readonly IndentSegment[] {
  const size = Math.max(1, Math.floor(tabSize))
  const leading = /^[ \t]*/.exec(text)?.[0] ?? ''
  const segments: IndentSegment[] = []
  let column = 0
  for (let index = 0; index < leading.length; index += 1) {
    const character = leading[index]
    const width = character === '\t' ? size - (column % size) : 1
    const level = Math.floor(column / size) % INDENT_LEVELS
    const previous = segments[segments.length - 1]
    if (previous !== undefined && previous.level === level && previous.to === index) {
      segments[segments.length - 1] = { ...previous, to: index + 1 }
    } else {
      segments.push({ from: index, to: index + 1, level })
    }
    column += width
  }
  if (column % size !== 0 && segments.length > 0) {
    const last = segments[segments.length - 1]!
    segments[segments.length - 1] = { ...last, misaligned: true }
  }
  return segments
}

function plainFile(path: string): boolean {
  const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase()
  const dot = name.lastIndexOf('.')
  const extension = dot < 0 ? name : name.slice(dot + 1)
  const base = dot < 0 ? name : name.slice(0, dot)
  return ['md', 'mdx', 'txt', 'text'].includes(extension) || base === 'license' || base === 'readme'
}

function createIndentRainbow(context: IdeEditorExtensionContext) {
  const { Decoration, ViewPlugin, syntaxTree } = context.codemirror
  const build = (view: EditorView): DecorationSet => {
    const lines = new Set<number>()
    for (const range of view.visibleRanges) {
      const first = view.state.doc.lineAt(range.from).number
      const last = view.state.doc.lineAt(range.to).number
      for (let number = first; number <= last; number += 1) lines.add(number)
    }
    const tree = syntaxTree(view.state)
    const ranges: Range<Decoration>[] = []
    for (const number of lines) {
      const line = view.state.doc.line(number)
      const leading = /^[ \t]*/.exec(line.text)?.[0] ?? ''
      if (leading.length === 0 || leading.length >= line.text.length) continue
      let node: SyntaxNodeLike | null = tree.resolveInner(line.from + leading.length, 1) as SyntaxNodeLike
      let comment = false
      while (node !== null) {
        if (node.type.name.toLowerCase().includes('comment')) { comment = true; break }
        node = node.parent
      }
      if (comment) continue
      for (const segment of indentSegments(line.text, view.state.tabSize)) {
        ranges.push({
          from: line.from + segment.from,
          to: line.from + segment.to,
          value: Decoration.mark({
            class: `gps-ide-indent gps-ide-indent-${segment.level}${segment.misaligned === true ? ' gps-ide-indent-misaligned' : ''}`,
          }),
        })
      }
    }
    return Decoration.set(ranges, true)
  }
  return ViewPlugin.fromClass(class {
    decorations: DecorationSet
    constructor(view: EditorView) { this.decorations = build(view) }
    update(update: ViewUpdate): void { this.decorations = build(update.view) }
  }, { decorations: plugin => plugin.decorations })
}

export function registerPlugin(): () => void {
  return registerIdeEditorContribution({
    id: 'ide-indent-rainbow',
    createExtensions: context => plainFile(context.path) ? null : createIndentRainbow(context),
  })
}
