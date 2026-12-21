import type { Range } from '@codemirror/state'
import type { Decoration, DecorationSet, EditorView, ViewUpdate } from '@codemirror/view'
import { registerIdeEditorContribution, type IdeEditorExtensionContext } from '../../../ide/src/client/editor-extension-api.ts'
import { functionScopeAtLine } from './function-scope.ts'

function createFunctionScopeLine(context: IdeEditorExtensionContext) {
  const { Decoration, ViewPlugin } = context.codemirror
  const build = (view: EditorView): DecorationSet => {
    const cursor = view.state.selection.main.head
    const line = view.state.doc.lineAt(cursor)
    const scope = functionScopeAtLine(view.state.doc.toString(), line.number - 1, context.extension)
    if (scope === null) return Decoration.none
    const ranges: Range<Decoration>[] = []
    for (let number = scope.startLine + 1; number <= scope.endLine + 1; number += 1) {
      const target = view.state.doc.line(number)
      ranges.push({ from: target.from, to: target.from, value: Decoration.line({ class: 'gps-ide-functionScopeLine' }) })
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
    id: 'ide-function-scope-line',
    createExtensions: context => createFunctionScopeLine(context),
  })
}
