import type { Range } from '@codemirror/state'
import type { Decoration, DecorationSet, EditorView, ViewUpdate } from '@codemirror/view'
import { registerIdeEditorContribution, type IdeEditorExtensionContext } from '../../../ide/src/client/editor-extension-api.ts'

export interface TextMatch {
  readonly from: number
  readonly to: number
  readonly value: string
}

export function csvFieldRanges(line: string, delimiter: string): readonly TextMatch[] {
  const ranges: TextMatch[] = []
  let start = 0
  let quoted = false
  for (let index = 0; index <= line.length; index += 1) {
    const character = line[index]
    if (character === '"') {
      if (quoted && line[index + 1] === '"') index += 1
      else quoted = !quoted
    } else if (!quoted && (character === delimiter || index === line.length)) {
      ranges.push({ from: start, to: index, value: line.slice(start, index) })
      start = index + 1
    }
  }
  return ranges
}

function createRainbowCsv(context: IdeEditorExtensionContext) {
  const { Decoration, ViewPlugin } = context.codemirror
  const build = (view: EditorView): DecorationSet => {
    const delimiter = context.extension === 'tsv' ? '\t' : ','
    const ranges: Range<Decoration>[] = []
    for (const range of view.visibleRanges) {
      const first = view.state.doc.lineAt(range.from).number
      const last = view.state.doc.lineAt(range.to).number
      for (let number = first; number <= last; number += 1) {
        const line = view.state.doc.line(number)
        csvFieldRanges(line.text, delimiter).forEach((field, column) => {
          if (field.to <= field.from) return
          ranges.push({
            from: line.from + field.from,
            to: line.from + field.to,
            value: Decoration.mark({ class: `gps-ide-rainbowCsv gps-ide-rainbowCsv-${column % 6}` }),
          })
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
    id: 'ide-rainbow-csv',
    createExtensions: context => context.extension === 'csv' || context.extension === 'tsv' ? createRainbowCsv(context) : null,
  })
}
