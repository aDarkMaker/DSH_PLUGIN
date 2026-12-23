import { useEffect, useLayoutEffect, useRef, useState, type ReactElement } from 'react'

export type TabMenuCommand = 'close' | 'closeOthers' | 'closeLeft' | 'closeRight' | 'closeAll' | 'copyPath' | 'copyRelativePath' | 'reveal'

export interface TabMenuState {
  readonly x: number
  readonly y: number
  readonly path: string
  readonly tabs: readonly string[]
}

interface TabMenuProps {
  readonly menu: TabMenuState | null
  readonly t: (key: string) => string
  readonly onClose: () => void
  readonly onCommand: (command: TabMenuCommand, path: string) => void
}

export function TabMenu({ menu, t, onClose, onCommand }: TabMenuProps): ReactElement | null {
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
    element.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus()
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
  const index = menu.tabs.indexOf(menu.path)
  const style = position ?? { left: menu.x, top: menu.y }
  const run = (command: TabMenuCommand): (() => void) => () => {
    onClose()
    onCommand(command, menu.path)
  }
  const item = (key: string, command: TabMenuCommand, disabled = false): ReactElement => (
    <button
      type="button"
      role="menuitem"
      className="gps-ide-explorerMenuItem"
      disabled={disabled}
      onClick={run(command)}
    >{t(key)}</button>
  )

  return (
    <div
      ref={menuRef}
      className="gps-ide-explorerMenu"
      role="menu"
      aria-label={t('tabActions')}
      style={{ left: style.left, top: style.top }}
      onContextMenu={event => event.preventDefault()}
      onKeyDown={event => {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return
        const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')]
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
      {item('closeTab', 'close')}
      {item('closeOthers', 'closeOthers', index < 0 || menu.tabs.length <= 1)}
      {item('closeLeft', 'closeLeft', index <= 0)}
      {item('closeRight', 'closeRight', index < 0 || index >= menu.tabs.length - 1)}
      {item('closeAll', 'closeAll', menu.tabs.length === 0)}
      <div className="gps-ide-explorerMenuSep" role="separator" />
      {item('copyPath', 'copyPath')}
      {item('copyRelativePath', 'copyRelativePath')}
      {item('revealInFinder', 'reveal')}
    </div>
  )
}
