import { afterAll, afterEach, describe, expect, test } from 'bun:test'
import { Window } from 'happy-dom'

const window = new Window({ url: 'http://localhost' })
const saved: Record<string, unknown> = {}
const globals = globalThis as unknown as Record<string, unknown>
for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event', 'DragEvent', 'KeyboardEvent', 'MouseEvent', 'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) {
  saved[key] = globals[key]
  try {
    globals[key] = key === 'window'
      ? window
      : key === 'document'
        ? window.document
        : (window as unknown as Record<string, unknown>)[key]
  } catch {}
}
const rtl = await import('@testing-library/react')
const { act, cleanup, fireEvent, render } = rtl
const { FileTree } = await import('../src/client/FileTree.tsx')
import type { IdeEntry } from '../src/types.ts'

afterEach(() => cleanup())

afterAll(async () => {
  for (const [key, value] of Object.entries(saved)) globals[key] = value
  await window.close()
})

const entries: Readonly<Record<string, readonly IdeEntry[]>> = {
  '': [
    { name: 'docs', path: 'docs', kind: 'directory' },
    { name: 'guide.md', path: 'guide.md', kind: 'file' },
    { name: 'readme.md', path: 'readme.md', kind: 'file' },
    { name: 'src', path: 'src', kind: 'directory' },
  ],
  docs: [{ name: 'readme.md', path: 'docs/readme.md', kind: 'file' }],
  src: [
    { name: 'lib', path: 'src/lib', kind: 'directory' },
    { name: 'main.ts', path: 'src/main.ts', kind: 'file' },
  ],
  'src/lib': [],
}

function createDataTransfer(): DataTransfer {
  const data = new Map<string, string>()
  const types: string[] = []
  return {
    effectAllowed: 'uninitialized',
    dropEffect: 'none',
    types,
    files: [],
    items: [],
    clearData: () => { data.clear(); types.length = 0 },
    getData: (format: string) => data.get(format) ?? '',
    setData: (format: string, value: string) => {
      data.set(format, value)
      if (!types.includes(format)) types.push(format)
    },
    setDragImage: () => {},
  } as unknown as DataTransfer
}

function renderTree(
  onMove: (entry: IdeEntry, directory: string) => void,
  onImportExternal: (paths: readonly string[], directory: string) => void = () => {},
  onDragOut: (entry: IdeEntry) => Promise<unknown> | void = () => {},
) {
  return render(
    <FileTree
      entries={entries}
      expanded={['', 'docs', 'src']}
      loading={{}}
      errors={{}}
      activePath={null}
      selectedDirectory=""
      rootName="workspace"
      closing={[]}
      copy={{
        emptyRoot: 'Empty', loading: 'Loading', readFailed: 'Failed', retry: 'Retry',
        newFile: 'New File', newFolder: 'New Folder', rename: 'Rename', root: 'Root',
      }}
      draft={null}
      onToggle={() => {}}
      onOpen={() => {}}
      onRename={() => {}}
      onDelete={() => {}}
      onMove={onMove}
      onDragOut={onDragOut}
      onImportExternal={onImportExternal}
      onMenu={() => {}}
      onSelectRoot={() => {}}
      onDraftChange={() => {}}
      onDraftSubmit={() => {}}
      onDraftCancel={() => {}}
      onDraftBlur={() => {}}
      onRetry={() => {}}
    />,
  )
}

function dispatchDrag(target: HTMLElement, type: string, dataTransfer: DataTransfer): void {
  const event = new window.Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer })
  fireEvent(target, event)
}

describe('IDE tree drag and drop', () => {
  test('moves a file into a folder after drag and drop', async () => {
    const moves: { readonly path: string; readonly target: string }[] = []
    const draggedOut: string[] = []
    const view = renderTree(
      (entry, directory) => { moves.push({ path: entry.path, target: directory }) },
      () => {},
      entry => { draggedOut.push(entry.path) },
    )
    const source = view.getByTitle('guide.md')
    const target = view.getByTitle('docs')
    const dataTransfer = createDataTransfer()
    dispatchDrag(source, 'dragstart', dataTransfer)
    expect(dataTransfer.effectAllowed).toBe('copyMove')
    expect(draggedOut).toEqual(['guide.md'])
    await act(async () => {})
    dispatchDrag(target, 'dragover', dataTransfer)
    expect(dataTransfer.dropEffect).toBe('move')
    expect(target.parentElement?.className).toContain('is-dropTarget')
    dispatchDrag(target, 'drop', dataTransfer)
    expect(moves).toEqual([{ path: 'guide.md', target: 'docs' }])
    expect(target.parentElement?.className).not.toContain('is-dropTarget')
  })

  test('accepts a native drag drop in the tree with the copy effect while still moving the entry', async () => {
    const moves: string[] = []
    const view = renderTree(
      entry => { moves.push(entry.path) },
      () => {},
      () => new Promise<void>(() => {}),
    )
    const dataTransfer = createDataTransfer()
    dispatchDrag(view.getByTitle('guide.md'), 'dragstart', dataTransfer)
    expect(dataTransfer.effectAllowed).toBe('copyMove')
    await act(async () => {})
    dispatchDrag(view.getByTitle('docs'), 'dragover', dataTransfer)
    expect(dataTransfer.dropEffect).toBe('copy')
    dispatchDrag(view.getByTitle('docs'), 'drop', dataTransfer)
    expect(moves).toEqual(['guide.md'])
  })

  test('supports dropping a folder on the workspace root', async () => {
    const moves: { readonly path: string; readonly target: string }[] = []
    const view = renderTree((entry, directory) => { moves.push({ path: entry.path, target: directory }) })
    const dataTransfer = createDataTransfer()
    dispatchDrag(view.getByTitle('src/lib'), 'dragstart', dataTransfer)
    await act(async () => {})
    dispatchDrag(view.getByRole('button', { name: /workspace/ }), 'dragover', dataTransfer)
    expect(dataTransfer.dropEffect).toBe('move')
    dispatchDrag(view.getByRole('button', { name: /workspace/ }), 'drop', dataTransfer)
    expect(moves).toEqual([{ path: 'src/lib', target: '' }])
  })

  test('blocks same-folder, self-nesting and conflicting-name drops', () => {
    const moves: string[] = []
    const view = renderTree(entry => { moves.push(entry.path) })
    const dataTransfer = createDataTransfer()

    dispatchDrag(view.getByTitle('guide.md'), 'dragstart', dataTransfer)
    dispatchDrag(view.getByRole('button', { name: /workspace/ }), 'dragover', dataTransfer)
    expect(dataTransfer.dropEffect).toBe('none')
    dispatchDrag(view.getByRole('button', { name: /workspace/ }), 'drop', dataTransfer)
    expect(moves).toEqual([])

    dispatchDrag(view.getByTitle('docs'), 'dragstart', dataTransfer)
    dispatchDrag(view.getByTitle('docs'), 'dragover', dataTransfer)
    expect(dataTransfer.dropEffect).toBe('none')
    expect(view.getByTitle('docs').parentElement?.className).toContain('is-dropInvalid')
    dispatchDrag(view.getByTitle('docs'), 'drop', dataTransfer)
    expect(moves).toEqual(['docs'])

    act(() => {})
    dispatchDrag(view.getByTitle('readme.md'), 'dragstart', dataTransfer)
    dispatchDrag(view.getByTitle('docs'), 'dragover', dataTransfer)
    expect(dataTransfer.dropEffect).toBe('none')
    expect(view.getByTitle('docs').parentElement?.className).toContain('is-dropInvalid')
  })

  test('imports computer files dropped on a folder and the workspace root', () => {
    const imports: { readonly paths: readonly string[]; readonly directory: string }[] = []
    const view = renderTree(() => {}, (paths, directory) => { imports.push({ paths, directory }) })
    const dropped = new window.File(['from finder'], 'from-finder.txt')
    const dragWindow = window as unknown as { __gpsIdeDesktopDrag?: { getPathForFile(file: File): string; startDrag(paths: readonly string[]): Promise<unknown> } }
    dragWindow.__gpsIdeDesktopDrag = {
      getPathForFile: file => file === dropped ? '/tmp/from-finder.txt' : '',
      startDrag: () => Promise.resolve(false),
    }
    try {
      const dataTransfer = createDataTransfer()
      dataTransfer.types.push('Files')
      ;(dataTransfer as unknown as { files: File[] }).files = [dropped]
      const target = view.getByTitle('docs')
      dispatchDrag(target, 'dragover', dataTransfer)
      expect(dataTransfer.dropEffect).toBe('copy')
      expect(target.parentElement?.className).toContain('is-dropTarget')
      dispatchDrag(target, 'drop', dataTransfer)
      expect(imports).toEqual([{ paths: ['/tmp/from-finder.txt'], directory: 'docs' }])

      const root = view.getByRole('button', { name: /workspace/ })
      dispatchDrag(root, 'dragover', dataTransfer)
      dispatchDrag(root, 'drop', dataTransfer)
      expect(imports.at(-1)).toEqual({ paths: ['/tmp/from-finder.txt'], directory: '' })
    } finally {
      delete dragWindow.__gpsIdeDesktopDrag
    }
  })

  test('clears the drag state when a native drag finishes outside the window', async () => {
    let finishDrag: (() => void) | undefined
    const pendingDrag = new Promise<void>(resolve => { finishDrag = resolve })
    const imports: { readonly paths: readonly string[]; readonly directory: string }[] = []
    const view = renderTree(() => {}, (paths, directory) => { imports.push({ paths, directory }) }, () => pendingDrag)
    const source = view.getByTitle('guide.md')
    const target = view.getByTitle('docs')
    const dataTransfer = createDataTransfer()
    dispatchDrag(source, 'dragstart', dataTransfer)
    await act(async () => {})
    expect(source.parentElement?.className).toContain('is-dragging')
    dispatchDrag(target, 'dragover', dataTransfer)
    expect(dataTransfer.dropEffect).toBe('copy')
    expect(target.parentElement?.className).toContain('is-dropTarget')
    finishDrag?.()
    await act(async () => {})
    expect(source.parentElement?.className).not.toContain('is-dragging')
    expect(target.parentElement?.className).not.toContain('is-dropTarget')

    const dropped = new window.File(['after a native drag'], 'after-drag.txt')
    const dragWindow = window as unknown as { __gpsIdeDesktopDrag?: { getPathForFile(file: File): string; startDrag(paths: readonly string[]): Promise<unknown> } }
    dragWindow.__gpsIdeDesktopDrag = {
      getPathForFile: file => file === dropped ? '/tmp/after-drag.txt' : '',
      startDrag: () => Promise.resolve(false),
    }
    try {
      const externalTransfer = createDataTransfer()
      externalTransfer.types.push('Files')
      ;(externalTransfer as unknown as { files: File[] }).files = [dropped]
      dispatchDrag(target, 'dragover', externalTransfer)
      expect(externalTransfer.dropEffect).toBe('copy')
      dispatchDrag(target, 'drop', externalTransfer)
      expect(imports).toEqual([{ paths: ['/tmp/after-drag.txt'], directory: 'docs' }])
    } finally {
      delete dragWindow.__gpsIdeDesktopDrag
    }
  })
})
