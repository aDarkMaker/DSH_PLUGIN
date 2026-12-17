export interface Point {
  readonly x: number
  readonly y: number
}

export interface Rect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface ComponentDetails {
  readonly framework: 'react' | 'vue' | 'svelte'
  readonly name?: string
  readonly stack: readonly string[]
  readonly props: Readonly<Record<string, string>>
}

export interface ElementInfo {
  readonly ref: string
  readonly tag: string
  readonly id: string
  readonly classes: readonly string[]
  readonly attributes: Readonly<Record<string, string>>
  readonly selector: string
  readonly xpath: string
  readonly ancestors: readonly string[]
  readonly text: string
  readonly rect: Rect
  readonly computed: Readonly<Record<string, string>>
  readonly styles: Readonly<Record<string, string>>
  readonly inspectorStyles: Readonly<Record<string, string>>
  readonly component?: ComponentDetails
  readonly designTokens: Readonly<Record<string, string>>
  readonly editableText: boolean
}

export interface CssEdit {
  readonly ref: string
  readonly target: string
  readonly property: string
  readonly before: string
  readonly after: string
}

export interface TextEdit {
  readonly ref: string
  readonly target: string
  readonly before: string
  readonly after: string
}

export type Mark =
  | { readonly id: string; readonly kind: 'draw'; readonly points: readonly Point[] }
  | {
    readonly id: string
    readonly kind: 'shape'
    readonly shape: 'rectangle' | 'ellipse' | 'arrow'
    readonly from: Point
    readonly to: Point
  }

export interface DesignNote {
  readonly id: string
  readonly targets: readonly ElementInfo[]
  readonly area?: Rect
  readonly areaElements?: readonly ElementInfo[]
  readonly marks: readonly Mark[]
  readonly text: string
  readonly cssEdits: readonly CssEdit[]
  readonly textEdits: readonly TextEdit[]
  readonly anchor: Point
}

export interface ViewportInfo {
  readonly width: number
  readonly height: number
  readonly dpr: number
}

export interface PageInfo {
  readonly url: string
  readonly title: string
  readonly viewport: ViewportInfo
}

export interface ChatImage {
  readonly name: string
  readonly dataUrl: string
}

export type ChatAction = 'insert' | 'send'

export interface ChatRequest {
  readonly id: string
  readonly sessionId: string
  readonly text: string
  readonly images: readonly ChatImage[]
  readonly action: ChatAction
}

export const CSS_EDITABLE_PROPERTIES = [
  { property: 'display', label: 'display', kind: 'text' },
  { property: 'position', label: 'position', kind: 'text' },
  { property: 'color', label: 'color', kind: 'color' },
  { property: 'background-color', label: 'background', kind: 'color' },
  { property: 'font-size', label: 'font size', kind: 'text' },
  { property: 'font-family', label: 'font family', kind: 'text' },
  { property: 'font-weight', label: 'font weight', kind: 'text' },
  { property: 'line-height', label: 'line height', kind: 'text' },
  { property: 'letter-spacing', label: 'letter spacing', kind: 'text' },
  { property: 'text-align', label: 'text align', kind: 'text' },
  { property: 'padding-top', label: 'padding top', kind: 'text' },
  { property: 'padding-right', label: 'padding right', kind: 'text' },
  { property: 'padding-bottom', label: 'padding bottom', kind: 'text' },
  { property: 'padding-left', label: 'padding left', kind: 'text' },
  { property: 'margin-top', label: 'margin top', kind: 'text' },
  { property: 'margin-bottom', label: 'margin bottom', kind: 'text' },
  { property: 'gap', label: 'gap', kind: 'text' },
  { property: 'flex-direction', label: 'flex direction', kind: 'text' },
  { property: 'justify-content', label: 'justify content', kind: 'text' },
  { property: 'align-items', label: 'align items', kind: 'text' },
  { property: 'width', label: 'width', kind: 'text' },
  { property: 'height', label: 'height', kind: 'text' },
  { property: 'border-radius', label: 'border radius', kind: 'text' },
  { property: 'opacity', label: 'opacity', kind: 'text' },
] as const

export const COMPUTED_STYLE_KEYS = [
  'color',
  'background-color',
  'font-size',
  'font-family',
  'display',
  'position',
] as const

export const ADDITIONAL_STYLE_KEYS = [
  'font-weight',
  'line-height',
  'letter-spacing',
  'text-align',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'gap',
  'flex-direction',
  'justify-content',
  'align-items',
  'flex-wrap',
  'width',
  'height',
  'border-radius',
  'border',
  'box-shadow',
  'opacity',
  'overflow',
  'grid-template-columns',
  'transform',
] as const
