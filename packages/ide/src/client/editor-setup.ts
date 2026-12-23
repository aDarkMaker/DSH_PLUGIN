import { HighlightStyle } from '@codemirror/language'
import { StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view'
import { tags } from '@lezer/highlight'

export const ideHighlightStyle = HighlightStyle.define([
  {
    tag: [
      tags.keyword, tags.modifier, tags.operatorKeyword, tags.controlKeyword,
      tags.definitionKeyword, tags.moduleKeyword,
    ],
    color: 'var(--ide-syntax-keyword)',
  },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: 'var(--ide-syntax-comment)', fontStyle: 'italic' },
  { tag: tags.docComment, color: 'var(--ide-syntax-doc)', fontStyle: 'italic' },
  {
    tag: [tags.string, tags.docString, tags.character, tags.attributeValue, tags.special(tags.string)],
    color: 'var(--ide-syntax-string)',
  },
  { tag: tags.regexp, color: 'var(--ide-syntax-string)' },
  { tag: tags.escape, color: 'var(--ide-syntax-escape)' },
  {
    tag: [tags.number, tags.integer, tags.float, tags.bool, tags.null, tags.atom, tags.constant(tags.variableName)],
    color: 'var(--ide-syntax-number)',
  },
  { tag: [tags.function(tags.variableName), tags.labelName], color: 'var(--ide-syntax-function)' },
  { tag: [tags.typeName, tags.className, tags.namespace], color: 'var(--ide-syntax-type)' },
  { tag: tags.propertyName, color: 'var(--ide-syntax-property)' },
  { tag: tags.attributeName, color: 'var(--ide-syntax-property)' },
  { tag: tags.tagName, color: 'var(--ide-syntax-tag)' },
  {
    tag: [
      tags.operator, tags.derefOperator, tags.arithmeticOperator, tags.logicOperator,
      tags.bitwiseOperator, tags.compareOperator, tags.updateOperator, tags.definitionOperator,
      tags.typeOperator, tags.controlOperator,
    ],
    color: 'var(--ide-syntax-operator)',
  },
  {
    tag: [tags.punctuation, tags.separator, tags.bracket, tags.angleBracket, tags.squareBracket, tags.paren, tags.brace],
    color: 'var(--ide-syntax-punctuation)',
  },
  { tag: [tags.meta, tags.documentMeta, tags.annotation, tags.processingInstruction], color: 'var(--ide-syntax-meta)' },
  {
    tag: [tags.heading, tags.heading1, tags.heading2, tags.heading3, tags.heading4, tags.heading5, tags.heading6],
    color: 'var(--ide-syntax-keyword)',
    fontWeight: '600',
  },
  { tag: [tags.link, tags.url], color: 'var(--ide-syntax-string)', textDecoration: 'underline' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: tags.quote, color: 'var(--ide-syntax-comment)', fontStyle: 'italic' },
  { tag: tags.monospace, fontFamily: 'var(--dsw-font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace)' },
  { tag: tags.inserted, color: 'var(--ide-syntax-inserted)' },
  { tag: tags.deleted, color: 'var(--ide-syntax-deleted)' },
  { tag: tags.changed, color: 'var(--ide-syntax-number)' },
  { tag: tags.invalid, color: 'var(--ide-syntax-invalid)', textDecoration: 'underline wavy' },
])

export const ideEditorTheme = EditorView.theme({
  '&': {
    height: '100%',
    color: 'var(--dsw-alias-label-primary)',
    backgroundColor: 'transparent',
    fontSize: '12.5px',
  },
  '.cm-scroller': {
    fontFamily: 'var(--dsw-font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace)',
    lineHeight: '1.65',
    overflow: 'auto',
  },
  '.cm-content': { padding: '8px 0', caretColor: 'var(--dsw-alias-label-primary)' },
  '.cm-gutters': {
    backgroundColor: 'transparent',
    color: 'var(--dsw-alias-label-tertiary)',
    border: '0',
  },
  '.cm-lineNumbers .cm-gutterElement': { minWidth: '32px', padding: '0 10px 0 12px' },
  '.cm-activeLine': { backgroundColor: 'color-mix(in srgb, var(--dsw-alias-interactive-bg-hover) 55%, transparent)' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--dsw-alias-label-secondary)' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': {
    backgroundColor: 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 28%, transparent)',
  },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--dsw-alias-label-primary)' },
  '.cm-searchMatch': { backgroundColor: 'color-mix(in srgb, var(--dsw-alias-state-warning-primary) 32%, transparent)' },
  '.cm-searchMatch.cm-searchMatch-selected': {
    backgroundColor: 'color-mix(in srgb, var(--dsw-alias-state-warning-primary) 55%, transparent)',
  },
  '.cm-panels': {
    backgroundColor: 'var(--dsw-alias-bg-layer-2)',
    color: 'var(--dsw-alias-label-primary)',
    borderColor: 'var(--dsw-alias-border-l2)',
  },
  '.cm-tooltip': {
    backgroundColor: 'var(--dsw-alias-bg-overlay)',
    color: 'var(--dsw-alias-label-primary)',
    borderColor: 'var(--dsw-alias-border-l2)',
  },
  '&.cm-focused': { outline: 'none' },
})

export const setChangedLines = StateEffect.define<readonly number[]>()

export const changedLinesField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, transaction) {
    let next = value.map(transaction.changes)
    for (const effect of transaction.effects) {
      if (!effect.is(setChangedLines)) continue
      const ranges = [...new Set(effect.value)]
        .filter(line => line >= 1 && line <= transaction.state.doc.lines)
        .sort((left, right) => left - right)
        .map(line => Decoration.line({ class: 'gps-ide-externalChange' }).range(transaction.state.doc.line(line).from))
      next = Decoration.set(ranges, true)
    }
    return next
  },
  provide: field => EditorView.decorations.from(field),
})

export const setDefinitionHover = StateEffect.define<{ readonly from: number; readonly to: number } | null>()

export const definitionHoverField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, transaction) {
    let next = value.map(transaction.changes)
    for (const effect of transaction.effects) {
      if (!effect.is(setDefinitionHover)) continue
      if (effect.value === null) {
        next = Decoration.none
        continue
      }
      const { from, to } = effect.value
      next = from >= 0 && from < to && to <= transaction.state.doc.length
        ? Decoration.set([Decoration.mark({ class: 'gps-ide-definitionLink' }).range(from, to)])
        : Decoration.none
    }
    return next
  },
  provide: field => EditorView.decorations.from(field),
})


export function minimalTextChange(previous: string, next: string): { readonly from: number; readonly to: number; readonly insert: string } {
  let start = 0
  const limit = Math.min(previous.length, next.length)
  while (start < limit && previous.charCodeAt(start) === next.charCodeAt(start)) start += 1
  let endPrevious = previous.length
  let endNext = next.length
  while (endPrevious > start && endNext > start
    && previous.charCodeAt(endPrevious - 1) === next.charCodeAt(endNext - 1)) {
    endPrevious -= 1
    endNext -= 1
  }
  return { from: start, to: endPrevious, insert: next.slice(start, endNext) }
}
