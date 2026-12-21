import { syntaxTree } from '@codemirror/language'
import { EditorState, Prec, type Extension } from '@codemirror/state'
import { Decoration, EditorView, keymap, ViewPlugin, WidgetType } from '@codemirror/view'
import { getIdeEditorContributions, type IdeCodeMirrorModules, type IdeEditorContribution, type IdeEditorExtensionContext } from './editor-extension-api.ts'
import { fileLanguageKey } from './language.ts'

const codeMirrorModules: IdeCodeMirrorModules = {
  Decoration, EditorView, ViewPlugin, WidgetType, Prec, keymap, syntaxTree,
}

export function editorPluginExtensions(path: string | null, tabSize = 2): Extension {
  if (path === null) return []
  const context: IdeEditorExtensionContext = {
    path,
    extension: fileLanguageKey(path),
    codemirror: codeMirrorModules,
  }
  const extensions: Extension[] = []
  for (const contribution of getIdeEditorContributions()) {
    const extension = contribution.createExtensions?.(context)
    if (extension !== undefined && extension !== null) {
      if (Array.isArray(extension)) extensions.push(...extension)
      else extensions.push(extension)
    }
  }
  return [extensions, EditorState.tabSize.of(tabSize)]
}

export function editorPluginCommands(): IdeEditorContribution['commands'] {
  return getIdeEditorContributions().flatMap(contribution => contribution.commands ?? [])
}
