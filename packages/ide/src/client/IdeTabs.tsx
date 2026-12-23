import { type KeyboardEvent as ReactKeyboardEvent, type ReactElement, type Ref } from 'react'
import { FileIcon } from './FileIcon.tsx'
import { basename, type BufferState, type Translate } from './ide-page-model.ts'

interface IdeTabsProps {
  readonly tabs: readonly string[]
  readonly files: Readonly<Record<string, BufferState>>
  readonly active: string | null
  readonly t: Translate
  readonly containerRef: Ref<HTMLDivElement>
  readonly onActivate: (path: string) => void
  readonly onClose: (path: string) => void
  readonly onKey: (event: ReactKeyboardEvent<HTMLButtonElement>, path: string) => void
  readonly onMenu: (path: string, x: number, y: number) => void
}

export function IdeTabs({
  tabs, files, active, t, containerRef, onActivate, onClose, onKey, onMenu,
}: IdeTabsProps): ReactElement {
  return (
    <div ref={containerRef} className="gps-ide-tabs" role="tablist" aria-label={t('files')}>
      {tabs.map((path, index) => {
        const buffer = files[path]
        const isDirty = buffer !== undefined && buffer.kind === 'text' && buffer.content !== buffer.saved
        const isChanged = buffer !== undefined && buffer.kind === 'text' && buffer.changedLines.length > 0
        return (
          <div
            key={path}
            className={`gps-ide-tab${active === path ? ' is-active' : ''}${isChanged ? ' is-changed' : ''}`}
            onAuxClick={event => {
              if (event.button !== 1) return
              event.preventDefault()
              onClose(path)
            }}
            onContextMenu={event => {
              event.preventDefault()
              onMenu(path, event.clientX, event.clientY)
            }}
          >
            <button
              className="gps-ide-tabButton"
              role="tab"
              aria-selected={active === path}
              tabIndex={active === path || active === null && index === 0 ? 0 : -1}
              title={path}
              onClick={() => onActivate(path)}
              onKeyDown={event => onKey(event, path)}
            >
              <FileIcon name={basename(path)} />
              <span className="gps-ide-tabName">{basename(path)}</span>
              {isDirty && <span className="gps-ide-dirtyMark" aria-label={t('unsaved')}>●</span>}
              {isChanged && !isDirty && <span className="gps-ide-changedMark" aria-label={t('conflict')}>●</span>}
            </button>
            <button
              className="gps-ide-tabClose"
              aria-label={`${t('closeTab')}: ${path}`}
              title={t('closeTab')}
              onClick={() => onClose(path)}
            >×</button>
          </div>
        )
      })}
    </div>
  )
}
