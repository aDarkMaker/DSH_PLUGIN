import { useEffect, useLayoutEffect, useRef, useState, type ReactElement } from 'react'
import type { IdeEntry } from '../types.ts'

export interface ExplorerMenuState {
  readonly x: number
  readonly y: number
  readonly target: IdeEntry | null
}

interface ExplorerMenuProps {
  readonly menu: ExplorerMenuState | null
  readonly t: (key: string) => string
  readonly onClose: () => void
  readonly onNewFile: (directory: string) => void
  readonly onNewFolder: (directory: string) => void
  readonly onRename: (entry: IdeEntry) => void
  readonly onDuplicate: (entry: IdeEntry) => void
  readonly onRemove: (entry: IdeEntry) => void
  readonly onCopyPath: (entry: IdeEntry) => void
  readonly onCopyRelativePath: (entry: IdeEntry) => void
  readonly onReveal: (entry: IdeEntry) => void
  readonly onRefresh: () => void
  readonly onCollapseAll: () => void
}

function parentDirectory(path: string): string {
  const slash = path.lastIndexOf('/')
  return slash < 0 ? '' : path.slice(0, slash)
}

export function ExplorerMenu({
  menu, t, onClose, onNewFile, onNewFolder, onRename, onDuplicate, onRemove, onCopyPath, onCopyRelativePath,
  onReveal, onRefresh, onCollapseAll,
}: ExplorerMenuProps): ReactElement | null {
  const menuRef = useRef<HTMLDivElement | null>(null)
  const [position, setPosition] = useState<{ readonly left: number; readonly top: number } | null>(null)

  useLayoutEffect(() => {
    if (menu === null) {
      setPosition(null)
      return
    }
    const element = menuRef.current
    if (element === null) return
    const rect = element.getBoundingClientRect()
    setPosition({
      left: Math.max(8, Math.min(menu.x, window.innerWidth - rect.width - 8)),
      top: Math.max(8, Math.min(menu.y, window.innerHeight - rect.height - 8)),
    })
    element.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus()
  }, [menu])

  useEffect(() => {
    if (menu === null) return
    const pointerDown = (event: PointerEvent): void => {
      if (menuRef.current !== null && !menuRef.current.contains(event.target as Node)) onClose()
    }
    const keyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      onClose()
    }
    window.addEventListener('pointerdown', pointerDown, true)
    window.addEventListener('keydown', keyDown, true)
    window.addEventListener('resize', onClose)
    window.addEventListener('blur', onClose)
    window.addEventListener('scroll', onClose, true)
    return () => {
      window.removeEventListener('pointerdown', pointerDown, true)
      window.removeEventListener('keydown', keyDown, true)
      window.removeEventListener('resize', onClose)
      window.removeEventListener('blur', onClose)
      window.removeEventListener('scroll', onClose, true)
    }
  }, [menu, onClose])

  if (menu === null) return null
  const target = menu.target
  const directory = target === null ? '' : target.kind === 'directory' ? target.path : parentDirectory(target.path)
  const run = (action: () => void): (() => void) => () => {
    onClose()
    action()
  }
  const style = position ?? { left: menu.x, top: menu.y }

  return (
    <div
      ref={menuRef}
      className="gps-ide-explorerMenu"
      role="menu"
      aria-label={t('files')}
      style={{ left: style.left, top: style.top }}
      onContextMenu={event => event.preventDefault()}
      onKeyDown={event => {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return
        const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')]
        if (items.length === 0) return
        event.preventDefault()
        const current = items.indexOf(document.activeElement as HTMLButtonElement)
        const next = event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? items.length - 1
            : (current + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
        items[next]?.focus()
      }}
    >
      {(target === null || target.kind === 'directory') && (
        <>
          <button type="button" role="menuitem" className="gps-ide-explorerMenuItem" onClick={run(() => onNewFile(directory))}>
            {t('newFile')}…
          </button>
          <button type="button" role="menuitem" className="gps-ide-explorerMenuItem" onClick={run(() => onNewFolder(directory))}>
            {t('newFolder')}…
          </button>
        </>
      )}
      {target === null ? (
        <>
          <div className="gps-ide-explorerMenuSep" role="separator" />
          <button type="button" role="menuitem" className="gps-ide-explorerMenuItem" onClick={run(onRefresh)}>
            {t('refresh')}
          </button>
          <button type="button" role="menuitem" className="gps-ide-explorerMenuItem" onClick={run(onCollapseAll)}>
            {t('collapseFolders')}
          </button>
        </>
      ) : (
        <>
          <div className="gps-ide-explorerMenuSep" role="separator" />
          <button type="button" role="menuitem" className="gps-ide-explorerMenuItem" onClick={run(() => onReveal(target))}>
            {t('revealInFinder')}
          </button>
          <div className="gps-ide-explorerMenuSep" role="separator" />
          <button type="button" role="menuitem" className="gps-ide-explorerMenuItem" onClick={run(() => onCopyPath(target))}>
            {t('copyPath')}
          </button>
          <button type="button" role="menuitem" className="gps-ide-explorerMenuItem" onClick={run(() => onCopyRelativePath(target))}>
            {t('copyRelativePath')}
          </button>
          <div className="gps-ide-explorerMenuSep" role="separator" />
          <button type="button" role="menuitem" className="gps-ide-explorerMenuItem" onClick={run(() => onRename(target))}>
            {t('rename')}…
          </button>
          {target.kind === 'file' && (
            <button type="button" role="menuitem" className="gps-ide-explorerMenuItem" onClick={run(() => onDuplicate(target))}>
              {t('duplicate')}
            </button>
          )}
          <div className="gps-ide-explorerMenuSep" role="separator" />
          <button type="button" role="menuitem" className="gps-ide-explorerMenuItem is-danger" onClick={run(() => onRemove(target))}>
            {t('delete')}
          </button>
        </>
      )}
    </div>
  )
}
