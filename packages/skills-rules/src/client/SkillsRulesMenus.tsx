import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { RuleItem } from '../types.ts'
import { filenameOfRule, shortDir, type Translate, type WorkspaceEntry } from './skills-rules-page-shared.tsx'

export function WorkspaceMenu({ items, value, onChange, t }: {
  readonly items: readonly WorkspaceEntry[]
  readonly value: string
  readonly onChange: (workspaceId: string) => void
  readonly t: Translate
}): ReactNode {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const current = items.find(item => item.workspaceId === value)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent): void => {
      if (rootRef.current?.contains(event.target as Node) !== true) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const choose = (next: string): void => {
    setOpen(false)
    if (next !== value) onChange(next)
  }

  return (
    <div className="sr-workspaceMenu" ref={rootRef}>
      <button
        type="button"
        className="sr-workspaceBtn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('scope.workspace')}
        disabled={items.length === 0}
        onClick={() => setOpen(open ? false : true)}
      >
        <span className="sr-workspaceButtonText">{current?.title ?? t('scope.noWorkspace')}</span>
        {current !== undefined ? <span className="sr-workspaceButtonPath">{shortDir(current.path)}</span> : null}
        <svg className="sr-chevron" width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path d="m3 4.5 3 3 3-3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open ? (
        <div className="sr-workspacePop" role="listbox" aria-label={t('scope.workspace')}>
          {items.map(item => (
            <button
              key={item.workspaceId}
              type="button"
              role="option"
              aria-selected={item.workspaceId === value}
              className="sr-workspaceOption"
              onClick={() => choose(item.workspaceId)}
            >
              <span className="sr-workspaceOptionText">
                <span className="sr-workspaceOptionTitle">{item.title}</span>
                <span className="sr-workspaceOptionPath">{item.path}</span>
              </span>
              {item.workspaceId === value ? <span className="sr-workspaceCheck" aria-hidden="true">✓</span> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function RuleCreateMenu({ rules, onPick, t }: {
  readonly rules: readonly RuleItem[]
  readonly onPick: (id: string) => void
  readonly t: Translate
}): ReactNode {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const missing = rules.filter(rule => !rule.exists)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent): void => {
      if (rootRef.current?.contains(event.target as Node) !== true) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  if (missing.length === 0) return null
  return (
    <div className="sr-workspaceMenu" ref={rootRef}>
      <button
        type="button"
        className="sr-btn sr-btnPrimary sr-btnSm"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(open ? false : true)}
      >
        {t('actions.newRule')}
      </button>
      {open ? (
        <div className="sr-workspacePop" role="listbox" aria-label={t('actions.newRule')}>
          {missing.map(rule => (
            <button
              key={rule.id}
              type="button"
              role="option"
              aria-selected={false}
              className="sr-workspaceOption"
              onClick={() => { setOpen(false); onPick(rule.id) }}
            >
              <span className="sr-workspaceOptionText">
                <span className="sr-workspaceOptionTitle">{filenameOfRule(rule.path)}</span>
                <span className="sr-workspaceOptionPath">{rule.path}</span>
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
