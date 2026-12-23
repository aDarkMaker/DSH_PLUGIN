import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { IDE_STYLE_PARTS } from '../src/client/style-parts.ts'

const css = IDE_STYLE_PARTS
  .map(part => readFileSync(path.join(import.meta.dir, '../src/client/styles', part), 'utf8'))
  .join('\n')
const nativeWindowSource = readFileSync(path.join(import.meta.dir, '../src/native-window.ts'), 'utf8')
const preloadSource = readFileSync(path.join(import.meta.dir, '../drag-preload.cjs'), 'utf8')

function braceBlock(source: string, start: number): string {
  let depth = 0
  let opened = false
  for (let index = start; index < source.length; index += 1) {
    if (source[index] === '{') {
      depth += 1
      opened = true
    }
    if (source[index] === '}') {
      depth -= 1
      if (opened && depth === 0) return source.slice(start, index + 1)
    }
  }
  return source.slice(start)
}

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

  test('keeps the workspace folder dropdown out of the native window drag region', () => {
    const selector = '.gps-ide-windowShell.is-nativeWindow .gps-ide-workspaceSwitcher {'
    const start = css.indexOf(selector)
    expect(start).toBeGreaterThanOrEqual(0)
    const rule = css.slice(start, css.indexOf('}', start) + 1)
    expect(rule).toContain('-webkit-app-region: no-drag')
  })

  test('removes the traffic-light inset when the native window is fullscreen', () => {
    const normalStart = css.indexOf('.gps-ide-windowShell.is-nativeWindow .gps-ide-header {')
    expect(normalStart).toBeGreaterThanOrEqual(0)
    expect(css.slice(normalStart, css.indexOf('}', normalStart) + 1)).toContain('padding-left: 96px')
    const fullscreenStart = css.indexOf('.gps-ide-windowShell.is-nativeWindow.is-nativeFullscreen .gps-ide-header {')
    expect(fullscreenStart).toBeGreaterThanOrEqual(0)
    expect(css.slice(fullscreenStart, css.indexOf('}', fullscreenStart) + 1)).toContain('padding-left: 12px')
  })

  test('keeps horizontal tab scrolling available without drawing a scrollbar', () => {
    const start = css.indexOf('.gps-ide-tabs {')
    expect(start).toBeGreaterThanOrEqual(0)
    const rule = css.slice(start, css.indexOf('}', start) + 1)
    expect(rule).toContain('overflow-x: auto')
    expect(rule).toContain('scrollbar-width: none')
    expect(css).toContain('.gps-ide-tabs::-webkit-scrollbar {\n  display: none;\n}')
  })

  test('forwards native fullscreen changes through the IDE preload bridge', () => {
    expect(nativeWindowSource).toContain("window.on('enter-full-screen'")
    expect(nativeWindowSource).toContain("window.on('leave-full-screen'")
    expect(nativeWindowSource).toContain("'gps-ide:fullscreen-changed'")
    expect(nativeWindowSource).toContain("'gps-ide:is-fullscreen'")
    expect(preloadSource).toContain("ipcRenderer.on('gps-ide:fullscreen-changed'")
    expect(preloadSource).toContain("ipcRenderer.invoke('gps-ide:is-fullscreen')")
  })

  test('rotates only the centered fold chevron and disables its motion for reduced-motion users', () => {
    expect(css).toContain('@keyframes gps-ide-fold-chevron-open')
    expect(css).toContain('@keyframes gps-ide-fold-chevron-close')
    expect(css).toContain('animation: gps-ide-fold-chevron-close 140ms ease-out')
    expect(css).toContain('animation: gps-ide-fold-chevron-open 160ms cubic-bezier(0.2, 0.75, 0.3, 1)')
    expect(css).not.toContain('gps-ide-foldCollapse')
    expect(css).not.toContain('gps-ide-foldReveal')
    const gutterStart = css.indexOf('.gps-ide .cm-foldGutter .cm-gutterElement {')
    expect(gutterStart).toBeGreaterThanOrEqual(0)
    const gutterRule = braceBlock(css, gutterStart)
    expect(gutterRule).toContain('display: flex')
    expect(gutterRule).toContain('align-items: center')
    expect(gutterRule).toContain('justify-content: center')
    expect(css).toContain('transform-box: view-box')
    expect(css).toContain('transform-origin: center')
    const reducedStart = css.indexOf('@media (prefers-reduced-motion: reduce) {')
    expect(reducedStart).toBeGreaterThanOrEqual(0)
    expect(braceBlock(css, reducedStart)).toContain('.gps-ide-foldMarker.is-animating .gps-ide-foldChevron')
  })

  test('keeps the tree width constrained and uses a slim custom Explorer scrollbar', () => {
    const rootStart = css.indexOf('.gps-ide-treeRoot {')
    expect(rootStart).toBeGreaterThanOrEqual(0)
    const rootRule = css.slice(rootStart, css.indexOf('}', rootStart) + 1)
    expect(rootRule).toContain('width: 100%')
    expect(rootRule).not.toContain('width: max-content')
    expect(css).toContain('.gps-ide-treeScroll::-webkit-scrollbar {\n  width: 6px')
    expect(css).toContain('.gps-ide-treeScroll::-webkit-scrollbar-track')
    expect(css).toContain('.gps-ide-treeScroll::-webkit-scrollbar-button {\n  display: none')
    expect(css).toContain('.gps-ide-treeScroll::-webkit-scrollbar-thumb')
    expect(css).toContain('overflow-x: hidden')
  })

  test('ellipsizes long file names in the tree, tabs, quick open and search results', () => {
    for (const selector of ['.gps-ide-treeName', '.gps-ide-tabName', '.gps-ide-quickName', '.gps-ide-searchFileName', '.gps-ide-explorerTitle']) {
      const start = css.indexOf(`${selector} {`)
      expect(start).toBeGreaterThanOrEqual(0)
      const rule = css.slice(start, css.indexOf('}', start) + 1)
      expect(rule).toContain('overflow: hidden')
      expect(rule).toContain('text-overflow: ellipsis')
      expect(rule).toContain('white-space: nowrap')
    }
    const quickNameStart = css.indexOf('.gps-ide-quickName {')
    const quickNameRule = css.slice(quickNameStart, css.indexOf('}', quickNameStart) + 1)
    expect(quickNameRule).toContain('min-width: 0')
    expect(quickNameRule).toContain('max-width: 65%')
    const quickDirStart = css.indexOf('.gps-ide-quickDir {')
    const quickDirRule = css.slice(quickDirStart, css.indexOf('}', quickDirStart) + 1)
    expect(quickDirRule).toContain('flex: 1 1 auto')
    expect(quickDirRule).toContain('min-width: 0')
  })

  test('compacts the narrow Explorer header so its title cannot overlap the search and file actions', () => {
    const mediaStart = css.indexOf('@media (max-width: 900px) {')
    expect(mediaStart).toBeGreaterThanOrEqual(0)
    const media = braceBlock(css, mediaStart)
    const headerStart = media.indexOf('  .gps-ide-explorerHeader {')
    expect(headerStart).toBeGreaterThanOrEqual(0)
    expect(braceBlock(media, headerStart)).toContain('gap: 4px')
    const actionsStart = media.indexOf('  .gps-ide-explorerActions {')
    expect(actionsStart).toBeGreaterThanOrEqual(0)
    expect(braceBlock(media, actionsStart)).toContain('gap: 0')
    const actionStart = media.indexOf('  .gps-ide-explorerAction {')
    expect(actionStart).toBeGreaterThanOrEqual(0)
    expect(braceBlock(media, actionStart)).toContain('width: 22px')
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
