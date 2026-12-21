import { syntaxTree } from '@codemirror/language'
import type { Extension, Range } from '@codemirror/state'
import { fileLanguageKey } from './language.ts'
import {
  Decoration, type DecorationSet, EditorView, ViewPlugin, WidgetType, type ViewUpdate,
} from '@codemirror/view'
type SyntaxTree = ReturnType<typeof syntaxTree>

interface SyntaxNodeLike {
  readonly type: { readonly name: string }
  readonly parent: SyntaxNodeLike | null
}

const HEX_COLOR_PATTERN = /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?![0-9a-fA-F])/g
const FUNCTION_COLOR_PATTERN = /\b(?:rgba?|hsla?)\([^()\r\n]{1,80}\)/g
const STRING_LANGUAGES = new Set(['js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx', 'mts', 'cts'])
const COLOR_PREVIEW_LANGUAGES = new Set(['css', 'scss', 'html', 'htm', 'js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx', 'mts', 'cts'])

export interface TextMatch {
  readonly from: number
  readonly to: number
  readonly value: string
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value))
}

function hexChannel(value: number): string {
  return Math.round(clamp(value, 0, 255)).toString(16).padStart(2, '0')
}

function rgbHex(red: number, green: number, blue: number): string {
  return `#${hexChannel(red)}${hexChannel(green)}${hexChannel(blue)}`
}

function rgbComponent(part: string): number | null {
  const match = /^(-?(?:\d+(?:\.\d+)?|\.\d+))(%?)$/.exec(part)
  if (match === null) return null
  const number = Number(match[1])
  return Number.isFinite(number) ? (match[2] === '%' ? number * 2.55 : number) : null
}

function percentComponent(part: string): number | null {
  const match = /^(\d+(?:\.\d+)?)%?$/.exec(part)
  return match === null ? null : Number(match[1])
}

function hueAngle(part: string): number | null {
  const match = /^(-?(?:\d+(?:\.\d+)?|\.\d+))(deg|grad|rad|turn)?$/i.exec(part)
  if (match === null) return null
  const number = Number(match[1])
  const unit = (match[2] ?? 'deg').toLowerCase()
  if (!Number.isFinite(number)) return null
  if (unit === 'turn') return number * 360
  if (unit === 'grad') return number * 0.9
  if (unit === 'rad') return number * 180 / Math.PI
  return number
}

export function colorToHex(value: string): string | null {
  const literal = value.trim()
  if (literal.startsWith('#')) {
    const digits = literal.slice(1)
    if (/^[0-9a-f]{3,4}$/i.test(digits)) {
      return `#${digits.slice(0, 3).split('').map(char => char + char).join('').toLowerCase()}`
    }
    if (/^(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test(digits)) return `#${digits.slice(0, 6).toLowerCase()}`
    return null
  }
  const functional = /^(rgba?|hsla?)\(([^()]*)\)$/i.exec(literal)
  if (functional === null) return null
  const parts = functional[2]!.replaceAll('/', ' ').replaceAll(',', ' ').trim().split(/\s+/).filter(Boolean)
  if (parts.length < 3) return null
  if (functional[1]!.toLowerCase().startsWith('rgb')) {
    const red = rgbComponent(parts[0]!)
    const green = rgbComponent(parts[1]!)
    const blue = rgbComponent(parts[2]!)
    return red === null || green === null || blue === null ? null : rgbHex(red, green, blue)
  }
  const hue = hueAngle(parts[0]!)
  const saturation = percentComponent(parts[1]!)
  const lightness = percentComponent(parts[2]!)
  if (hue === null || saturation === null || lightness === null) return null
  const s = clamp(saturation, 0, 100) / 100
  const l = clamp(lightness, 0, 100) / 100
  const chroma = (1 - Math.abs(2 * l - 1)) * s
  const huePart = (((hue % 360) + 360) % 360) / 60
  const x = chroma * (1 - Math.abs((huePart % 2) - 1))
  const red = huePart < 1 ? chroma : huePart < 2 ? x : huePart < 3 ? 0 : huePart < 4 ? 0 : huePart < 5 ? x : chroma
  const green = huePart < 1 ? x : huePart < 2 ? chroma : huePart < 3 ? chroma : huePart < 4 ? x : 0
  const blue = huePart < 1 ? 0 : huePart < 2 ? 0 : huePart < 3 ? x : huePart < 4 ? chroma : huePart < 5 ? chroma : x
  const offset = l - chroma / 2
  return rgbHex((red + offset) * 255, (green + offset) * 255, (blue + offset) * 255)
}

export function colorMatches(text: string): readonly TextMatch[] {
  const matches: TextMatch[] = []
  for (const pattern of [HEX_COLOR_PATTERN, FUNCTION_COLOR_PATTERN]) {
    pattern.lastIndex = 0
    for (let match = pattern.exec(text); match !== null; match = pattern.exec(text)) {
      if (colorToHex(match[0]) !== null) matches.push({ from: match.index, to: match.index + match[0].length, value: match[0] })
    }
  }
  return matches.sort((left, right) => left.from - right.from)
}

function isCommentName(name: string): boolean {
  return name.toLowerCase().includes('comment')
}

function insideName(tree: SyntaxTree, position: number, test: (name: string) => boolean): boolean {
  let node: SyntaxNodeLike | null = tree.resolveInner(position, 1)
  while (node !== null) {
    if (test(node.type.name)) return true
    node = node.parent
  }
  return false
}

function commentContains(tree: SyntaxTree, from: number, to: number): boolean {
  return insideName(tree, from, isCommentName) && insideName(tree, Math.max(from, to - 1), isCommentName)
}

function stringContains(tree: SyntaxTree, from: number, to: number): boolean {
  return insideName(tree, from, name => name.toLowerCase().includes('string')) && insideName(tree, Math.max(from, to - 1), name => name.toLowerCase().includes('string'))
}

class ColorSwatchWidget extends WidgetType {
  constructor(private readonly value: string, private readonly pickerValue: string) {
    super()
  }

  override eq(other: WidgetType): boolean {
    return other instanceof ColorSwatchWidget && other.value === this.value && other.pickerValue === this.pickerValue
  }

  override toDOM(view: EditorView): HTMLElement {
    const input = document.createElement('input')
    input.type = 'color'
    input.className = 'gps-ide-colorSwatch'
    input.value = this.pickerValue
    input.title = `Choose color for ${this.value}`
    input.setAttribute('aria-label', `Choose color for ${this.value}`)
    input.addEventListener('change', () => {
      const picked = input.value.toLowerCase()
      const end = view.posAtDOM(input)
      const start = end - this.value.length
      if (start < 0 || view.state.doc.sliceString(start, end) !== this.value) return
      if (picked === this.pickerValue) return
      view.dispatch({ changes: { from: start, to: end, insert: picked }, userEvent: 'input' })
    })
    for (const eventName of ['pointerdown', 'mousedown', 'click']) {
      input.addEventListener(eventName, event => { event.stopPropagation() })
    }
    return input
  }

  override ignoreEvent(): boolean {
    return true
  }
}

function extensionsFor(path: string | null): { readonly colors: boolean; readonly extension: string } {
  if (path === null) return { colors: false, extension: '' }
  const extension = fileLanguageKey(path)
  return { colors: COLOR_PREVIEW_LANGUAGES.has(extension), extension }
}

function buildDecorations(view: EditorView, colors: boolean, extension: string): DecorationSet {
  const { state } = view
  const tree = syntaxTree(state)
  const lines = new Set<number>()
  for (const range of view.visibleRanges) {
    const first = state.doc.lineAt(range.from).number
    const last = state.doc.lineAt(range.to).number
    for (let number = first; number <= last; number += 1) lines.add(number)
  }
  const ranges: Range<Decoration>[] = []
  for (const number of lines) {
    const line = state.doc.line(number)
    if (!colors) continue
    for (const match of colorMatches(line.text)) {
      const from = line.from + match.from
      const to = line.from + match.to
      if (commentContains(tree, from, to)) continue
      const needsString = STRING_LANGUAGES.has(extension)
      if (needsString && !stringContains(tree, from, to)) continue
      const pickerValue = colorToHex(match.value)
      if (pickerValue === null) continue
      ranges.push(Decoration.widget({
        widget: new ColorSwatchWidget(match.value, pickerValue),
        side: 1,
      }).range(to))
    }
  }
  ranges.sort((left, right) => left.from - right.from)
  return Decoration.set(ranges, true)
}

class IdeDecorationsPlugin {
  decorations: DecorationSet

  constructor(view: EditorView, private readonly colors: boolean, private readonly extension: string) {
    this.decorations = buildDecorations(view, colors, extension)
  }

  update(update: ViewUpdate): void {
    this.decorations = buildDecorations(update.view, this.colors, this.extension)
  }
}

export function editorEnhancements(path: string | null): Extension {
  if (path === null) return []
  const options = extensionsFor(path)
  return ViewPlugin.fromClass(
    class extends IdeDecorationsPlugin {
      constructor(view: EditorView) {
        super(view, options.colors, options.extension)
      }
    },
    { decorations: plugin => plugin.decorations },
  )
}
