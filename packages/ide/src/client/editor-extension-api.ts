import type { syntaxTree } from '@codemirror/language'
import type { Extension, Prec } from '@codemirror/state'
import type { Decoration, EditorView, keymap, ViewPlugin, WidgetType } from '@codemirror/view'

export interface IdeCodeMirrorModules {
  readonly Decoration: typeof Decoration
  readonly EditorView: typeof EditorView
  readonly ViewPlugin: typeof ViewPlugin
  readonly WidgetType: typeof WidgetType
  readonly Prec: typeof Prec
  readonly keymap: typeof keymap
  readonly syntaxTree: typeof syntaxTree
}

export interface IdeEditorExtensionContext {
  readonly path: string
  readonly extension: string
  readonly codemirror: IdeCodeMirrorModules
}

export interface IdeEditorCommandAvailabilityContext {
  readonly path: string
  readonly extension: string
  readonly content: string
  readonly root: string | null
}

export interface IdeEditorCommandContext extends IdeEditorCommandAvailabilityContext {
  setContent(content: string): void
  notify(message: string, kind?: 'info' | 'error'): void
}

export interface IdeEditorCommand {
  readonly id: string
  readonly label: string
  readonly title?: string
  readonly shortcut?: string
  readonly when?: (context: IdeEditorCommandAvailabilityContext) => boolean
  run(context: IdeEditorCommandContext): void | Promise<void>
}

export interface IdeEditorContribution {
  readonly id: string
  readonly createExtensions?: (context: IdeEditorExtensionContext) => Extension | readonly Extension[] | null | undefined
  readonly commands?: readonly IdeEditorCommand[]
}

interface IdeEditorExtensionStore {
  readonly contributions: Map<string, IdeEditorContribution>
  readonly listeners: Set<() => void>
  snapshot: readonly IdeEditorContribution[]
}

const IDE_EDITOR_EXTENSIONS_KEY = '__DSH_IDE_EDITOR_EXTENSIONS_V1__'

function extensionStore(): IdeEditorExtensionStore {
  const host = globalThis as typeof globalThis & { [IDE_EDITOR_EXTENSIONS_KEY]?: IdeEditorExtensionStore }
  if (host[IDE_EDITOR_EXTENSIONS_KEY] === undefined) {
    host[IDE_EDITOR_EXTENSIONS_KEY] = { contributions: new Map(), listeners: new Set(), snapshot: [] }
  }
  return host[IDE_EDITOR_EXTENSIONS_KEY]
}

function refreshSnapshot(store: IdeEditorExtensionStore): void {
  store.snapshot = [...store.contributions.values()]
  for (const listener of [...store.listeners]) listener()
}

export function registerIdeEditorContribution(contribution: IdeEditorContribution): () => void {
  const store = extensionStore()
  store.contributions.set(contribution.id, contribution)
  refreshSnapshot(store)
  return () => {
    if (store.contributions.get(contribution.id) !== contribution) return
    store.contributions.delete(contribution.id)
    refreshSnapshot(store)
  }
}

export function subscribeIdeEditorContributions(listener: () => void): () => void {
  const store = extensionStore()
  store.listeners.add(listener)
  return () => { store.listeners.delete(listener) }
}

export function getIdeEditorContributions(): readonly IdeEditorContribution[] {
  return extensionStore().snapshot
}

export function editorCommandMatchesShortcut(
  shortcut: string,
  event: { readonly key: string; readonly ctrlKey: boolean; readonly metaKey: boolean; readonly altKey: boolean; readonly shiftKey: boolean },
): boolean {
  const parts = shortcut.split('-')
  const key = parts.pop()?.toLowerCase()
  if (key === undefined || event.key.toLowerCase() !== key) return false
  const modifiers = new Set(parts.map(part => part.toLowerCase()))
  if (modifiers.has('shift') !== event.shiftKey) return false
  if (modifiers.has('alt') !== event.altKey) return false
  if (modifiers.has('mod') && !(event.ctrlKey || event.metaKey)) return false
  if (modifiers.has('ctrl') && !event.ctrlKey) return false
  if (modifiers.has('meta') && !event.metaKey) return false
  if (!modifiers.has('mod') && !modifiers.has('ctrl') && !modifiers.has('meta') && (event.ctrlKey || event.metaKey)) return false
  return true
}
