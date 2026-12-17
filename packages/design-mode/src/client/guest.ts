export const PROBE_GLOBAL = '__dshDesignModeProbe'

export function designProbeSource(): string {
  return `void (${installDesignProbe.toString()})(${JSON.stringify(PROBE_GLOBAL)})`
}

/**
 * Runs inside the visited page through webview.executeJavaScript. It must be
 * self-contained: the function is serialized with toString and cannot capture
 * anything from this module. It exposes only plain JSON values to the host.
 */
export function installDesignProbe(globalName: string): void {
  const host = window as unknown as Record<string, unknown>
  if (host[globalName] !== undefined) return

  const COMPUTED_KEYS = ['color', 'background-color', 'font-size', 'font-family', 'display', 'position']
  const MORE_KEYS = [
    'font-weight', 'line-height', 'letter-spacing', 'text-align', 'padding-top', 'padding-right',
    'padding-bottom', 'padding-left', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
    'gap', 'flex-direction', 'justify-content', 'align-items', 'flex-wrap', 'width', 'height',
    'border-radius', 'border', 'box-shadow', 'opacity', 'overflow', 'grid-template-columns', 'transform',
  ]
  const ATTRIBUTE_KEYS = [
    'type', 'name', 'href', 'src', 'alt', 'placeholder', 'role', 'aria-label', 'aria-labelledby',
    'title', 'disabled', 'checked', 'for', 'data-testid', 'data-test', 'value', 'target', 'rel',
    'inputmode', 'contenteditable',
  ]
  const EDITABLE_STYLE_PROPERTIES = new Set<string>([
    'display', 'position', 'color', 'background-color', 'font-size', 'font-family', 'font-weight',
    'line-height', 'letter-spacing', 'text-align', 'padding-top', 'padding-right', 'padding-bottom',
    'padding-left', 'margin-top', 'margin-bottom', 'gap', 'flex-direction', 'justify-content',
    'align-items', 'width', 'height', 'border-radius', 'opacity',
  ].concat(MORE_KEYS))
  const INSPECTOR_KEYS = [
    'display', 'position', 'color', 'background-color', 'font-size', 'font-family', 'font-weight',
    'line-height', 'letter-spacing', 'text-align', 'padding-top', 'padding-right', 'padding-bottom',
    'padding-left', 'margin-top', 'margin-bottom', 'gap', 'flex-direction', 'justify-content',
    'align-items', 'width', 'height', 'border-radius', 'opacity',
  ]

  const refs = new Map<string, Element>()
  const ids = new WeakMap<Element, string>()
  const applied = new WeakMap<Element, Map<string, { value: string; priority: string }>>()
  let sequence = 0

  const clip = (value: string, max: number): string => {
    const flat = value.replace(/\s+/g, ' ').trim()
    return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
  }

  const escapeClass = (value: string): string => {
    const css = (window as unknown as { CSS?: { escape?: (text: string) => string } }).CSS
    if (css !== undefined && typeof css.escape === 'function') return css.escape(value)
    return value.replace(/[^a-zA-Z0-9_-]/g, character => `\\${character}`)
  }

  const intern = (element: Element): string => {
    const existing = ids.get(element)
    if (existing !== undefined) return existing
    sequence += 1
    const id = `el-${sequence}`
    ids.set(element, id)
    refs.set(id, element)
    return id
  }

  const labelOf = (element: Element): string => {
    const tag = element.tagName.toLowerCase()
    const id = element.id === '' ? '' : `#${element.id}`
    const classes = Array.from(element.classList).slice(0, 3).map(name => `.${name}`).join('')
    return `${tag}${id}${classes}`
  }

  const attributesOf = (element: Element): Record<string, string> => {
    const result: Record<string, string> = {}
    for (const key of ATTRIBUTE_KEYS) {
      const value = element.getAttribute(key)
      if (value !== null) result[key] = clip(value, 120)
    }
    return result
  }

  const segmentOf = (element: Element): string => {
    const tag = element.tagName.toLowerCase()
    if (element.id !== '') return `${tag}#${escapeClass(element.id)}`
    const classes = Array.from(element.classList).slice(0, 2).map(name => `.${escapeClass(name)}`).join('')
    let index = 1
    let sibling = element.previousElementSibling
    while (sibling !== null) {
      if (sibling.tagName === element.tagName) index += 1
      sibling = sibling.previousElementSibling
    }
    return `${tag}${classes}${index > 1 ? `:nth-of-type(${index})` : ''}`
  }

  const selectorOf = (element: Element): string => {
    const parts: string[] = []
    let current: Element | null = element
    while (current !== null && current !== document.documentElement) {
      parts.unshift(segmentOf(current))
      if (current.id !== '') break
      current = current.parentElement
      if (parts.length >= 6) break
    }
    return parts.join(' > ')
  }

  const xpathOf = (element: Element): string => {
    const parts: string[] = []
    let current: Element | null = element
    while (current !== null) {
      let index = 1
      let sibling = current.previousElementSibling
      while (sibling !== null) {
        if (sibling.tagName === current.tagName) index += 1
        sibling = sibling.previousElementSibling
      }
      parts.unshift(`${current.tagName.toLowerCase()}[${index}]`)
      current = current.parentElement
    }
    return `/${parts.join('/')}`
  }

  const ancestorsOf = (element: Element): string[] => {
    const result: string[] = []
    let current = element.parentElement
    while (current !== null && current !== document.documentElement && result.length < 6) {
      result.push(labelOf(current))
      current = current.parentElement
    }
    return result
  }

  const textOf = (element: Element): string => {
    const html = element as HTMLElement
    const text = (html.innerText ?? html.textContent ?? '').trim()
    return clip(text, 200)
  }

  const hasEditableTextNode = (element: Element): boolean => {
    const tag = element.tagName.toLowerCase()
    if (['svg', 'img', 'input', 'textarea', 'select', 'script', 'style', 'canvas', 'video', 'audio'].includes(tag)) return false
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    let node = walker.nextNode()
    while (node !== null) {
      if ((node.nodeValue ?? '').trim().length > 0) return true
      node = walker.nextNode()
    }
    return false
  }

  const propsOf = (props: unknown): Record<string, string> => {
    const result: Record<string, string> = {}
    if (typeof props !== 'object' || props === null) return result
    let count = 0
    for (const key of Object.keys(props as Record<string, unknown>)) {
      if (count >= 10) break
      if (['children', 'ref', 'key', 'dangerouslySetInnerHTML'].includes(key)) continue
      const value = (props as Record<string, unknown>)[key]
      if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        result[key] = clip(String(value), 100)
        count += 1
      }
    }
    return result
  }

  const componentOf = (element: Element): unknown => {
    let current: Element | null = element
    for (let level = 0; level < 8 && current !== null; level += 1) {
      const record = current as unknown as Record<string, unknown>
      const key = Object.keys(record).find(name => name.startsWith('__reactFiber$') || name.startsWith('__reactInternalInstance$'))
      if (key !== undefined) {
        let fiber = record[key] as { type?: unknown; elementType?: unknown; return?: unknown; memoizedProps?: unknown } | null
        const stack: string[] = []
        let name: string | undefined
        let props: Record<string, string> = {}
        let count = 0
        while (fiber !== null && fiber !== undefined && count < 80) {
          const type = fiber.type ?? fiber.elementType
          let candidate = ''
          if (typeof type === 'function') {
            const fn = type as { displayName?: string; name?: string }
            candidate = fn.displayName ?? fn.name ?? ''
          }
          else if (typeof type === 'object' && type !== null) candidate = (type as { displayName?: string; name?: string }).displayName
            ?? (type as { name?: string }).name ?? ''
          if (candidate !== '' && !['Fragment', 'StrictMode', 'Suspense', 'Profiler'].includes(candidate)) {
            if (name === undefined) {
              name = candidate
              props = propsOf(fiber.memoizedProps)
            }
            if (!stack.includes(candidate)) stack.push(candidate)
          }
          fiber = fiber.return as typeof fiber
          count += 1
        }
        if (stack.length > 0) return { framework: 'react', name, stack: stack.slice(0, 8), props }
        break
      }
      const vue = record.__vueParentComponent as { type?: { name?: string; __name?: string }; parent?: unknown; props?: unknown } | undefined
      if (vue !== undefined) {
        const stack: string[] = []
        let cursor: typeof vue | undefined = vue
        let count = 0
        while (cursor !== undefined && count < 30) {
          const candidate = cursor.type?.name ?? cursor.type?.__name ?? ''
          if (candidate !== '') stack.push(candidate)
          cursor = cursor.parent as typeof vue
          count += 1
        }
        if (stack.length > 0) return { framework: 'vue', name: stack[0], stack: stack.slice(0, 8), props: propsOf(vue.props) }
      }
      if (record.__svelte_meta !== undefined) return { framework: 'svelte', stack: [], props: {} }
      current = current.parentElement
    }
    return undefined
  }

  const tokensOf = (element: Element, values: Set<string>): Record<string, string> => {
    const result: Record<string, string> = {}
    const style = getComputedStyle(element)
    const visit = (rules: CSSRuleList): void => {
      for (let index = 0; index < rules.length && Object.keys(result).length < 12; index += 1) {
        const rule = rules.item(index)
        if (rule === null) continue
        const nested = (rule as CSSGroupingRule).cssRules
        if (nested !== undefined) {
          try { visit(nested) } catch { /* nested rules can be inaccessible */ }
        }
        const declarations = (rule as CSSStyleRule).style
        if (declarations === undefined) continue
        for (let propertyIndex = 0; propertyIndex < declarations.length; propertyIndex += 1) {
          const name = declarations.item(propertyIndex)
          if (!name.startsWith('--')) continue
          const resolved = style.getPropertyValue(name).trim()
          if (resolved === '' || !values.has(resolved)) continue
          result[name] = clip(resolved, 80)
          if (Object.keys(result).length >= 12) break
        }
      }
    }
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        if (sheet.cssRules !== null) visit(sheet.cssRules)
      } catch { /* cross-origin stylesheets stay unreadable */ }
    }
    return result
  }

  const describeElement = (element: Element): Record<string, unknown> => {
    const rect = element.getBoundingClientRect()
    const computedStyle = getComputedStyle(element)
    const computed: Record<string, string> = {}
    for (const key of COMPUTED_KEYS) computed[key] = clip(computedStyle.getPropertyValue(key), 140)
    const styles: Record<string, string> = {}
    for (const key of MORE_KEYS) {
      const value = computedStyle.getPropertyValue(key).trim()
      if (value === '' || ['normal', 'none', 'auto', 'rgba(0, 0, 0, 0)', '0px'].includes(value)) continue
      styles[key] = clip(value, 120)
    }
    const inspectorStyles: Record<string, string> = {}
    for (const key of INSPECTOR_KEYS) inspectorStyles[key] = clip(computedStyle.getPropertyValue(key).trim(), 140)
    const values = new Set([...Object.values(computed), ...Object.values(styles)])
    const component = componentOf(element)
    const result: Record<string, unknown> = {
      ref: intern(element),
      tag: element.tagName.toLowerCase(),
      id: element.id,
      classes: Array.from(element.classList).slice(0, 8),
      attributes: attributesOf(element),
      selector: selectorOf(element),
      xpath: xpathOf(element),
      ancestors: ancestorsOf(element),
      text: textOf(element),
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      computed,
      styles,
      inspectorStyles,
      designTokens: tokensOf(element, values),
      editableText: hasEditableTextNode(element),
    }
    if (component !== undefined) result.component = component
    return result
  }

  const elementFrom = (ref: string): Element | null => {
    const element = refs.get(ref)
    return element !== undefined && element.isConnected ? element : null
  }

  const api = {
    ping: (): boolean => true,
    viewport: (): Record<string, number> => ({
      width: window.innerWidth,
      height: window.innerHeight,
      dpr: window.devicePixelRatio,
    }),
    captureViewport: async (): Promise<Record<string, unknown>> => {
      const render = (window as unknown as { html2canvas?: (element: Element, options: Record<string, unknown>) => Promise<HTMLCanvasElement> }).html2canvas
      if (typeof render !== 'function') return { ok: false, error: 'html2canvas is not loaded' }
      try {
        const width = window.innerWidth
        const height = window.innerHeight
        const style = getComputedStyle(document.body)
        const canvas = await render(document.documentElement, {
          logging: false,
          useCORS: true,
          allowTaint: false,
          backgroundColor: style.backgroundColor === 'rgba(0, 0, 0, 0)' ? '#ffffff' : style.backgroundColor,
          width,
          height,
          windowWidth: width,
          windowHeight: height,
          scrollX: -window.scrollX,
          scrollY: -window.scrollY,
          scale: Math.min(window.devicePixelRatio || 1, 2),
        })
        return { ok: true, dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height }
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) }
      }
    },
    describeAt: (x: number, y: number): Record<string, unknown> | null => {
      const element = document.elementFromPoint(x, y)
      return element === null ? null : describeElement(element)
    },
    byRef: (ref: string): Record<string, unknown> | null => {
      const element = elementFrom(ref)
      return element === null ? null : describeElement(element)
    },
    parent: (ref: string): Record<string, unknown> | null => {
      const element = elementFrom(ref)
      const parent = element?.parentElement ?? null
      if (parent === null || parent === document.documentElement) return null
      return describeElement(parent)
    },
    child: (ref: string, x: number, y: number): Record<string, unknown> | null => {
      const element = elementFrom(ref)
      if (element === null) return null
      if (element === document.documentElement) {
        return document.body === null ? null : describeElement(document.body)
      }
      const at = document.elementFromPoint(x, y)
      if (at !== null && at !== element && element.contains(at)) {
        let child: Element = at
        while (child.parentElement !== null && child.parentElement !== element) child = child.parentElement
        if (child !== document.head && child !== document.documentElement) return describeElement(child)
      }
      const candidates = Array.from(element.children).filter(child => {
        const tag = child.tagName.toLowerCase()
        return tag !== 'script' && tag !== 'style' && tag !== 'link' && tag !== 'meta' && tag !== 'template'
      })
      const visible = candidates.filter(child => {
        const rect = child.getBoundingClientRect()
        return rect.width > 0 && rect.height > 0
      })
      const next = visible[0] ?? candidates[0]
      return next === undefined ? null : describeElement(next)
    },
    area: (x: number, y: number, width: number, height: number): Record<string, unknown>[] => {
      const sampled = new Set<Element>()
      const columns = 5
      const rows = 4
      for (let row = 1; row <= rows; row += 1) {
        for (let column = 1; column <= columns; column += 1) {
          const px = x + (width * column) / (columns + 1)
          const py = y + (height * row) / (rows + 1)
          const fromPoint = typeof document.elementsFromPoint === 'function'
            ? document.elementsFromPoint(px, py)
            : [document.elementFromPoint(px, py)].filter((element): element is Element => element !== null)
          for (const element of fromPoint) {
            if (element !== document.documentElement && element !== document.body) sampled.add(element)
          }
        }
      }
      const all = Array.from(sampled)
      const leaves = all.filter(element => !all.some(other => other !== element && element.contains(other)))
      const areaOf = (element: Element): number => {
        const rect = element.getBoundingClientRect()
        return rect.width * rect.height
      }
      leaves.sort((left, right) => areaOf(left) - areaOf(right))
      return leaves.slice(0, 8).map(describeElement)
    },
    applyStyle: (ref: string, property: string, value: string): boolean => {
      const element = elementFrom(ref) as HTMLElement | null
      if (element === null || !EDITABLE_STYLE_PROPERTIES.has(property)) return false
      if (value.length > 200) return false
      let record = applied.get(element)
      if (record === undefined) {
        record = new Map()
        applied.set(element, record)
      }
      if (!record.has(property)) {
        record.set(property, {
          value: element.style.getPropertyValue(property),
          priority: element.style.getPropertyPriority(property),
        })
      }
      if (value.trim() === '') element.style.removeProperty(property)
      else element.style.setProperty(property, value.trim())
      return true
    },
    resetStyles: (ref: string): boolean => {
      const element = elementFrom(ref) as HTMLElement | null
      if (element === null) return false
      const record = applied.get(element)
      if (record === undefined) return true
      for (const [property, original] of record) {
        if (original.value === '') element.style.removeProperty(property)
        else element.style.setProperty(property, original.value, original.priority)
      }
      applied.delete(element)
      return true
    },
    applyText: (ref: string, text: string): boolean => {
      const element = elementFrom(ref)
      if (element === null) return false
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
      let best: Text | null = null
      let bestLength = 0
      let node = walker.nextNode()
      while (node !== null) {
        const value = node.nodeValue ?? ''
        const length = value.trim().length
        if (length > bestLength) {
          best = node as Text
          bestLength = length
        }
        node = walker.nextNode()
      }
      if (best === null) return false
      best.nodeValue = text
      return true
    },
    textValue: (ref: string): string | null => {
      const element = elementFrom(ref)
      return element === null ? null : textOf(element)
    },
  }
  host[globalName] = api
}
