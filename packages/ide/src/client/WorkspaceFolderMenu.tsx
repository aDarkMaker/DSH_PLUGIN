import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactElement } from 'react'
import { workspaceFolderName } from './workspace-name.ts'

type Translate = (key: string) => string

interface WorkspaceFolderMenuProps {
  readonly root: string
  readonly recentFolders: readonly string[]
  readonly disabled: boolean
  readonly t: Translate
  readonly onOpenFolder: () => void
  readonly onOpenRecent: (path: string) => void
}

export function WorkspaceFolderMenu({
  root, recentFolders, disabled, t, onOpenFolder, onOpenRecent,
}: WorkspaceFolderMenuProps): ReactElement {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const name = workspaceFolderName(root) || t('workspace')

  useEffect(() => {
    if (!open) return
    const pointerDown = (event: PointerEvent): void => {
      if (event.target instanceof Node && menuRef.current?.contains(event.target) === true) return
      if (triggerRef.current?.contains(event.target as Node) === true) return
      setOpen(false)
    }
    const keyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
      triggerRef.current?.focus()
    }
    const close = (): void => setOpen(false)
    window.addEventListener('pointerdown', pointerDown, true)
    window.addEventListener('keydown', keyDown, true)
    window.addEventListener('resize', close)
    window.addEventListener('blur', close)
    return () => {
      window.removeEventListener('pointerdown', pointerDown, true)
      window.removeEventListener('keydown', keyDown, true)
      window.removeEventListener('resize', close)
      window.removeEventListener('blur', close)
    }
  }, [open])

  useEffect(() => {
    if (open) menuRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
  }, [open])

  useEffect(() => {
    if (disabled) setOpen(false)
  }, [disabled])

  const choose = (action: () => void): void => {
    setOpen(false)
    action()
  }

  const onMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return
    const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
    if (items.length === 0) return
    event.preventDefault()
    const current = items.indexOf(document.activeElement as HTMLButtonElement)
    const next = event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? items.length - 1
        : (current + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
    items[next]?.focus()
  }

  return (
    <div className="gps-ide-workspaceSwitcher">
      <button
        ref={triggerRef}
        type="button"
        className="gps-ide-workspaceButton"
        title={root}
        aria-label={t('workspaceMenu')}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(value => !value)}
        onKeyDown={event => {
          if (event.key !== 'ArrowDown') return
          event.preventDefault()
          setOpen(true)
        }}
      >
        <span className="gps-ide-workspaceName">{name}</span>
        <svg className="gps-ide-workspaceChevron" width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path d="m2.75 4.25 3.25 3.3 3.25-3.3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div
          ref={menuRef}
          className="gps-ide-workspaceMenu"
          role="menu"
          aria-label={t('workspaceMenu')}
          onKeyDown={onMenuKeyDown}
        >
          <button type="button" role="menuitem" className="gps-ide-workspaceMenuItem" onClick={() => choose(onOpenFolder)}>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M1.8 4.6c0-.5.4-.9.9-.9h3.1l1.3 1.5h6.2c.5 0 .9.4.9.9v5.8c0 .5-.4.9-.9.9H2.7c-.5 0-.9-.4-.9-.9V4.6Z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
            </svg>
            {t('openFolder')}
          </button>
          {recentFolders.length > 0 && (
            <>
              <div className="gps-ide-workspaceMenuSeparator" role="separator" />
              <div className="gps-ide-workspaceMenuLabel">{t('recentFolders')}</div>
              {recentFolders.map(path => (
                <button
                  key={path}
                  type="button"
                  role="menuitem"
                  className="gps-ide-workspaceMenuItem is-recent"
                  title={path}
                  onClick={() => choose(() => onOpenRecent(path))}
                >
                  <span className="gps-ide-workspaceRecentName">{workspaceFolderName(path) || path}</span>
                  <span className="gps-ide-workspaceRecentPath">{path}</span>
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  )
}
