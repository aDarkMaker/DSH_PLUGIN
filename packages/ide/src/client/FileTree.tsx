import {
  memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactElement,
} from 'react'
import type { IdeEntry } from '../types.ts'
import { fileIconFor } from './file-icons.ts'
import { folderIconFor } from './folder-icons.ts'
import {
  layoutTreeBody, treeBranchOffset, TREE_INDENT, TREE_MESSAGE_HEIGHT, TREE_ROW, TREE_ROW_STEP, type TreeBodyLayout, type TreeChildLayout,
} from './tree-layout.ts'
import { TREE_SETTLE_MS } from './motion.ts'

export interface FileTreeCopy {
  readonly emptyRoot: string
  readonly loading: string
  readonly readFailed: string
  readonly retry: string
  readonly changed?: string
  readonly newFile: string
  readonly newFolder: string
  readonly rename: string
  readonly root: string
}

export interface TreeDraft {
  readonly directory: string
  readonly kind: 'file' | 'directory'
  readonly value: string
  readonly busy?: boolean
  readonly mode?: 'create' | 'rename'
  readonly originalPath?: string
  readonly originalKind?: IdeEntry['kind']
}

export interface FileTreeProps {
  readonly entries: Readonly<Record<string, readonly IdeEntry[]>>
  readonly expanded: readonly string[]
  readonly loading: Readonly<Record<string, boolean>>
  readonly errors: Readonly<Record<string, string>>
  readonly activePath: string | null
  readonly selectedDirectory: string
  readonly rootName: string
  readonly changedPaths?: ReadonlySet<string>
  readonly closing?: readonly string[]
  readonly copy: FileTreeCopy
  readonly draft: TreeDraft | null
  readonly onToggle: (path: string) => void
  readonly onOpen: (path: string) => void
  readonly onRename: (entry: IdeEntry) => void
  readonly onDelete: (entry: IdeEntry) => void
  readonly onMenu: (target: IdeEntry | null, point: { readonly x: number; readonly y: number }) => void
  readonly onSelectRoot: () => void
  readonly onDraftChange: (value: string) => void
  readonly onDraftSubmit: () => void
  readonly onDraftCancel: () => void
  readonly onDraftBlur: () => void
  readonly onRetry: (path: string) => void
}

interface TreeContext extends FileTreeProps {
  readonly expandedSet: ReadonlySet<string>
  readonly closingSet: ReadonlySet<string>
}

function rowStyle(depth: number): CSSProperties {
  return {
    paddingLeft: depth === 0 ? 8 : TREE_ROW_STEP,
    '--gps-tree-inset': depth === 0 ? '0px' : `${TREE_INDENT}px`,
  } as CSSProperties
}

function TreeMessage({ path, depth, context, forceLoading = false }: {
  readonly path: string
  readonly depth: number
  readonly context: TreeContext
  readonly forceLoading?: boolean
}): ReactElement | null {
  const error = context.errors[path] ?? ''
  if (error !== '') {
    return (
      <div className="gps-ide-treeMessage" style={{ paddingLeft: depth === 0 ? 8 : TREE_ROW_STEP }}>
        {context.copy.readFailed}: {error}
        <button className="gps-ide-linkButton" onClick={() => context.onRetry(path)}>{context.copy.retry}</button>
      </div>
    )
  }
  if (forceLoading || context.loading[path] === true) {
    return (
      <div className="gps-ide-treeMessage" style={{ paddingLeft: depth === 0 ? 8 : TREE_ROW_STEP }}>
        {context.copy.loading}
      </div>
    )
  }
  return null
}

function TreeRows({ body, depth, context }: {
  readonly body: TreeBodyLayout
  readonly depth: number
  readonly context: TreeContext
}): ReactElement {
  return (
    <ul className="gps-ide-treeList" role={depth === 0 ? 'tree' : 'group'}>
      {body.children.map(child => <TreeNode key={child.entry.path} node={child} depth={depth} context={context} />)}
    </ul>
  )
}

const DRAFT_PATH = '\u0000gps-ide-draft'

function TreeDraftNode({ node, depth, context }: {
  readonly node: TreeChildLayout
  readonly depth: number
  readonly context: TreeContext
}): ReactElement | null {
  const draft = context.draft
  const inputRef = useRef<HTMLInputElement | null>(null)
  useEffect(() => {
    if (draft !== null && draft.busy !== true) inputRef.current?.focus()
  }, [draft?.busy, draft?.directory, draft?.kind, draft?.mode, draft?.originalPath])
  if (draft === null) return null
  const placeholder = draft.mode === 'rename'
    ? context.copy.rename
    : draft.kind === 'directory' ? context.copy.newFolder : context.copy.newFile
  return (
    <li className="gps-ide-treeNode is-draft" role="treeitem" aria-selected="true">
      <div className="gps-ide-treeRow" style={rowStyle(depth)}>
        <span className="gps-ide-treeDraft">
          <img
            className="gps-ide-fileIcon"
            src={draft.kind === 'directory'
              ? folderIconFor(node.entry.name || placeholder, false)
              : fileIconFor(node.entry.name || placeholder, 'file')}
            alt=""
            draggable={false}
          />
          <input
            ref={inputRef}
            className="gps-ide-draftInput"
            value={draft.value}
            placeholder={placeholder}
            aria-label={placeholder}
            autoFocus
            spellCheck={false}
            disabled={draft.busy === true}
            onChange={event => context.onDraftChange(event.target.value)}
            onBlur={() => context.onDraftBlur()}
            onKeyDown={event => {
              if (event.key === 'Enter') {
                event.preventDefault()
                event.stopPropagation()
                context.onDraftSubmit()
              } else if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                context.onDraftCancel()
              }
            }}
          />
        </span>
      </div>
    </li>
  )
}

function TreeNode({ node, depth, context }: {
  readonly node: TreeChildLayout
  readonly depth: number
  readonly context: TreeContext
}): ReactElement {
  const { entry, body } = node
  if (entry.path === DRAFT_PATH) return <TreeDraftNode node={node} depth={depth} context={context} />
  const isDirectory = entry.kind === 'directory'
  const isExpanded = isDirectory && context.expandedSet.has(entry.path)
  const isClosing = isDirectory && context.closingSet.has(entry.path)
  const isOpen = isExpanded && !isClosing
  const isActive = context.activePath === entry.path
  const isTarget = isDirectory && context.selectedDirectory === entry.path
  const isChanged = context.changedPaths?.has(entry.path) === true
  const isPath = context.activePath !== null
    && (context.activePath === entry.path || (isDirectory && context.activePath.startsWith(`${entry.path}/`)))
  const branchOffset = treeBranchOffset(depth)

  const keyDown = (event: ReactKeyboardEvent<HTMLButtonElement>): void => {
    if (event.key === 'Enter' || event.key === 'F2' || event.key === 'F12') {
      if (isDirectory && event.key === 'Enter') {
        event.preventDefault()
        context.onToggle(entry.path)
        return
      }
      event.preventDefault()
      event.stopPropagation()
      context.onRename(entry)
      return
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      event.stopPropagation()
      context.onDelete(entry)
      return
    }
    if (event.key === ' ' && event.shiftKey === false) {
      if (isDirectory) {
        event.preventDefault()
        context.onToggle(entry.path)
      } else if (entry.kind === 'file') {
        event.preventDefault()
        context.onOpen(entry.path)
      }
    }
  }

  const toggle = (): void => { context.onToggle(entry.path) }
  const open = (): void => { context.onOpen(entry.path) }
  const openMenu = (event: ReactMouseEvent<HTMLDivElement>): void => {
    event.preventDefault()
    event.stopPropagation()
    context.onMenu(entry, { x: event.clientX, y: event.clientY })
  }

  return (
    <li
      className={`gps-ide-treeNode${isDirectory ? ' is-dir' : ''}${isOpen ? ' is-expanded' : ''}${isClosing ? ' is-closing' : ''}${isActive ? ' is-active' : ''}${isTarget ? ' is-target' : ''}${isPath ? ' is-path' : ''}${depth === 0 && isPath ? ' is-root-path' : ''}`}
      role="treeitem"
      aria-expanded={isDirectory ? isOpen : undefined}
      aria-selected={isActive || isTarget}
      data-depth={depth}
    >
      <div className="gps-ide-treeRow" style={rowStyle(depth)} onContextMenu={openMenu}>
        <button
          className="gps-ide-treeButton"
          type="button"
          title={entry.path}
          aria-keyshortcuts="Enter F2 F12 Delete Space"
          onClick={() => { if (isDirectory) toggle(); else if (entry.kind === 'file') open() }}
          onKeyDown={keyDown}
        >
          <img
            className="gps-ide-fileIcon"
            src={isDirectory ? folderIconFor(entry.name, isExpanded) : fileIconFor(entry.name, entry.kind)}
            alt=""
            draggable={false}
          />
          <span className="gps-ide-treeName">{entry.name}</span>
          {isChanged && <span className="gps-ide-treeChanged" title={context.copy.changed} />}
          {isDirectory && (
            <svg className="gps-ide-treeChevron" width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path d="m3.5 5.25 3.5 3.5 3.5-3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </button>
      </div>
      {isExpanded && body !== null && body.children.length > 0 && (
        <div
          className={`gps-ide-treeBranchClip${isClosing ? ' is-closing' : ''}`}
          style={{ marginLeft: branchOffset }}
          aria-hidden={isClosing ? true : undefined}
        >
          <div className="gps-ide-treeBranch">
            <svg
              className="gps-ide-treeLines"
              width={TREE_INDENT}
              height={body.height}
              viewBox={`0 0 ${TREE_INDENT} ${body.height}`}
              fill="none"
              aria-hidden="true"
            >
              <path className="gps-ide-treeBase" d={body.basePath} />
              {body.reachPath !== null && <path className="gps-ide-treeReach" d={body.reachPath} />}
            </svg>
            <TreeRows body={body} depth={depth + 1} context={context} />
          </div>
        </div>
      )}
      {isExpanded && body === null && context.errors[entry.path] !== undefined && context.errors[entry.path] !== '' && (
        <div
          className={`gps-ide-treeBranchClip is-message${isClosing ? ' is-closing' : ''}`}
          style={{ marginLeft: branchOffset, minHeight: TREE_MESSAGE_HEIGHT }}
          aria-hidden={isClosing ? true : undefined}
        >
          <div className="gps-ide-treeBranch">
            <TreeMessage path={entry.path} depth={depth + 1} context={context} />
          </div>
        </div>
      )}
    </li>
  )
}

function FileTreeImpl(props: FileTreeProps): ReactElement {
  const expandedSet = useMemo(() => new Set(props.expanded), [props.expanded])
  const closingSet = useMemo(() => new Set(props.closing ?? []), [props.closing])
  const context = useMemo<TreeContext>(() => ({ ...props, expandedSet, closingSet }), [closingSet, expandedSet, props])
  const motionSignature = `${props.expanded.join('\0')}\u0001${(props.closing ?? []).join('\0')}`
  const settledSignature = useRef(motionSignature)
  const previousExpandedSize = useRef(expandedSet.size)
  const previousClosingSize = useRef(closingSet.size)
  const motionTimer = useRef<number | undefined>(undefined)
  const [animating, setAnimating] = useState(false)
  useLayoutEffect(() => {
    if (settledSignature.current === motionSignature) return
    settledSignature.current = motionSignature
    const opened = expandedSet.size > previousExpandedSize.current
    const reopened = closingSet.size < previousClosingSize.current && expandedSet.size >= previousExpandedSize.current
    const startedClosing = closingSet.size > previousClosingSize.current
    previousExpandedSize.current = expandedSet.size
    previousClosingSize.current = closingSet.size
    if (!opened && !reopened && !startedClosing) return
    setAnimating(true)
    if (motionTimer.current !== undefined) window.clearTimeout(motionTimer.current)
    motionTimer.current = window.setTimeout(() => {
      motionTimer.current = undefined
      setAnimating(false)
    }, TREE_SETTLE_MS)
  }, [closingSet, expandedSet, motionSignature])
  useEffect(() => () => {
    if (motionTimer.current !== undefined) window.clearTimeout(motionTimer.current)
  }, [])
  const displayEntries = useMemo(() => {
    const draft = props.draft
    if (draft === null) return props.entries
    const list = props.entries[draft.directory] ?? []
    const originalPath = draft.originalPath
    const originalName = originalPath?.slice(originalPath.lastIndexOf('/') + 1) ?? ''
    const placeholder = draft.value.trim() !== ''
      ? draft.value.trim()
      : draft.mode === 'rename'
        ? originalName || props.copy.rename
        : draft.kind === 'directory' ? props.copy.newFolder : props.copy.newFile
    const draftEntry: IdeEntry = {
      name: placeholder,
      path: DRAFT_PATH,
      kind: draft.kind,
    }
    if (draft.mode === 'rename' && originalPath !== undefined) {
      const originalIndex = list.findIndex(entry => entry.path === originalPath)
      if (originalIndex >= 0) {
        const next = list.filter(entry => entry.path !== originalPath)
        next.splice(originalIndex, 0, draftEntry)
        return { ...props.entries, [draft.directory]: next }
      }
    }
    return { ...props.entries, [draft.directory]: [draftEntry, ...list] }
  }, [props.copy.newFile, props.copy.newFolder, props.copy.rename, props.draft, props.entries])
  const messagePaths = useMemo(
    () => new Set(Object.entries(props.errors).filter(([, message]) => message !== '').map(([path]) => path)),
    [props.errors],
  )
  const body = useMemo(
    () => layoutTreeBody('', displayEntries, expandedSet, props.activePath, messagePaths),
    [displayEntries, messagePaths, props.activePath, expandedSet],
  )
  const rootEntries = displayEntries['']
  return (
    <div className={`gps-ide-treeRoot${animating ? ' is-animating' : ''}`}>
      <button
        type="button"
        className={`gps-ide-rootTarget${props.selectedDirectory === '' ? ' is-selected' : ''}`}
        aria-pressed={props.selectedDirectory === ''}
        title={`${props.rootName} — ${props.copy.root}`}
        onClick={props.onSelectRoot}
      >
        <img className="gps-ide-fileIcon" src={folderIconFor(props.rootName, true)} alt="" draggable={false} />
        <span className="gps-ide-rootName">{props.rootName}</span>
        <span className="gps-ide-rootTag">{props.copy.root}</span>
      </button>
      {body === null && <TreeMessage path="" depth={0} context={context} forceLoading />}
      {body !== null && rootEntries !== undefined && rootEntries.length === 0 && (
        <div className="gps-ide-treeMessage">{props.copy.emptyRoot}</div>
      )}
      {body !== null && body.children.length > 0 && <TreeRows body={body} depth={0} context={context} />}
    </div>
  )
}

export const FileTree = memo(FileTreeImpl)
