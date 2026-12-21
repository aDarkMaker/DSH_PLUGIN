import type { Range } from '@codemirror/state'
import type { Decoration, DecorationSet, EditorView, ViewUpdate } from '@codemirror/view'
import { registerIdeEditorContribution, type IdeEditorExtensionContext } from '../../../ide/src/client/editor-extension-api.ts'

const ANNOTATION_PATTERN = /\b(TODO|FIXME|HACK|BUG|NOTE|XXX|OPTIMIZE|REVIEW|WARN|WARNING|DEPRECATED|CHANGED)\b/g

export interface TextMatch {
  readonly from: number
  readonly to: number
  readonly value: string
}

export function annotationMatches(text: string): readonly TextMatch[] {
  const matches: TextMatch[] = []
  ANNOTATION_PATTERN.lastIndex = 0
  for (let match = ANNOTATION_PATTERN.exec(text); match !== null; match = ANNOTATION_PATTERN.exec(text)) {
    matches.push({ from: match.index, to: match.index + match[0].length, value: match[0].toLowerCase() })
  }
  return matches
}

interface SyntaxNodeLike {
  readonly type: { readonly name: string }
  readonly parent: SyntaxNodeLike | null
}

function commentContains(tree: { resolveInner(position: number, side?: 0 | 1 | -1): SyntaxNodeLike }, from: number, to: number): boolean {
  const check = (position: number): boolean => {
    let node: SyntaxNodeLike | null = tree.resolveInner(position, 1)
    while (node !== null) {
      if (node.type.name.toLowerCase().includes('comment')) return true
      node = node.parent
    }
    return false
  }
  return check(from) && check(Math.max(from, to - 1))
}

function createTodoHighlight(context: IdeEditorExtensionContext) {
  const { Decoration, ViewPlugin, syntaxTree } = context.codemirror
  const build = (view: EditorView): DecorationSet => {
    const tree = syntaxTree(view.state)
    const ranges: Range<Decoration>[] = []
    for (const range of view.visibleRanges) {
      const first = view.state.doc.lineAt(range.from).number
      const last = view.state.doc.lineAt(range.to).number
      for (let number = first; number <= last; number += 1) {
        const line = view.state.doc.line(number)
        for (const match of annotationMatches(line.text)) {
          const from = line.from + match.from
          const to = line.from + match.to
          if (commentContains(tree, from, to)) {
            ranges.push({ from, to, value: Decoration.mark({ class: `gps-ide-annotation gps-ide-annotation-${match.value}` }) })
          }
        }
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
    id: 'ide-todo-highlight',
    createExtensions: context => createTodoHighlight(context),
  })
}
