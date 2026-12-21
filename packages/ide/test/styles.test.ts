import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const css = readFileSync(path.join(import.meta.dir, '../src/client/styles.css'), 'utf8')

describe('IDE stylesheet guard', () => {
  test('braces stay balanced after editing motion and sidebar selectors', () => {
    let depth = 0
    for (const char of css) {
      if (char === '{') depth += 1
      if (char === '}') depth -= 1
      expect(depth).toBeGreaterThanOrEqual(0)
    }
    expect(depth).toBe(0)
  })

  test('keeps the top bar, tree motion and profile selectors present', () => {
    expect(css).toContain('.gps-ide-headerActions')
    expect(css).toContain('.gps-ide-treeBranchClip.is-closing')
    expect(css).toContain('body[data-ds-dark-theme] .gps-ide')
    expect(css).toContain('.gps-ide-profileChip')
    expect(css).toContain('.gps-ide-explorerMenu')
    expect(css).toContain('.gps-ide-explorerMenuItem.is-danger')
    expect(css).toContain('.gps-ide-explorerHeader')
    expect(css).toContain('.gps-ide-explorerAction')
    expect(css).toContain('.gps-ide-draftInput')
    expect(css).toContain('.gps-ide-panelDock')
    expect(css).toContain('.gps-ide-bottomPanel')
    expect(css).toContain('.gps-ide-panelDots')
    expect(css).toContain('.gps-ide-panelResizer')
    expect(css).toContain('body.gps-ide-panelResizing')
    expect(css).toContain('.gps-ide-rootTarget.is-selected')
    expect(css).toContain('.gps-ide-treeNode.is-target')
    expect(css).toContain('.gps-ide-consoleLine')
    expect(css).toContain('.gps-ide-portRow')
    expect(css).toContain('.gps-ide-terminalView')
    expect(css).toContain('height: var(--gps-ide-panel-height, clamp(220px, 42vh, 360px))')
    expect(css).toContain('margin: 0 4px 4px')
    expect(css).not.toContain('mask-image: linear-gradient(to bottom, transparent 0, #000 14px)')
    expect(css).toContain('.gps-ide-consoleLine.is-info .gps-ide-consoleLevel')
    expect(css).toContain('--console-level-color')
    expect(css).toContain('transition: grid-template-rows 160ms')
    expect(css).toContain('transition: visibility 0s linear 160ms')
  })

  test('keeps extension decorations, centered dialogs and input focus-ring guards', () => {
    expect(css).toContain('.gps-ide-indent-misaligned')
    expect(css).toContain('.gps-ide-rainbowCsv-0')
    expect(css).toContain('.gps-ide-functionScopeLine')
    expect(css).toContain('.gps-ide-indent-3')
    expect(css).toContain('.gps-ide-dialogBackdrop')
    expect(css).toContain('.gps-ide-problemRow')
    expect(css).toContain('.gps-ide-problemMessage')
    expect(css).toContain('.gps-ide-rainbowCsv-0')
    expect(css).toContain('align-items: center')
    expect(css).toContain('.gps-ide .gps-ide-searchInput:focus-visible')
    expect(css).toContain('outline: none')
    expect(css).toContain('flex-direction: column')
  })
})
