import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { DesignSurface, type WebviewElement } from './DesignBody.tsx'
import type { DeviceViewport } from './devices.ts'
import cssText from './styles.css'

interface LayerRect {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

const SELECTOR = 'webview[data-sidebar-browser-frame="webview"]'

export function createBrowserDesignHost(BrowserBody: (props: any) => ReactNode): (props: any) => ReactNode {
  return function BrowserDesignHost(props: any): ReactNode {
    const hostRef = useRef<HTMLDivElement | null>(null)
    const [webview, setWebview] = useState<WebviewElement | null>(null)
    const [layer, setLayer] = useState<LayerRect | null>(null)
    const [device, setDevice] = useState<DeviceViewport | null>(null)
    const [toolbar, setToolbar] = useState<HTMLElement | null>(null)
    const tabInfo = props.useTabInfo()
    const state = props.useBrowserState(tabInfo.tab.id)
    const target = state?.frame?.target
    const url = typeof target?.url === 'string' ? target.url : ''
    const title = typeof target?.title === 'string' ? target.title : ''

    useLayoutEffect(() => {
      const host = hostRef.current
      if (host === null) return
      let node: WebviewElement | null = null
      let toolbarNode: HTMLElement | null = null
      let resize: ResizeObserver | null = null
      const measure = (): void => {
        const found = host.querySelector(SELECTOR) as WebviewElement | null
        if (found !== node) {
          if (resize !== null && node !== null) resize.unobserve(node)
          node = found
          if (resize !== null && node !== null) resize.observe(node)
          setWebview(node)
        }
        const form = host.querySelector('form') as HTMLElement | null
        if (form !== toolbarNode) {
          toolbarNode = form
          setToolbar(form)
        }
        if (node === null) {
          setLayer(null)
          return
        }
        const hostBox = host.getBoundingClientRect()
        const webviewBox = node.getBoundingClientRect()
        const next: LayerRect = {
          left: webviewBox.left - hostBox.left,
          top: webviewBox.top - hostBox.top,
          width: webviewBox.width,
          height: webviewBox.height,
        }
        if (next.width <= 0 || next.height <= 0) {
          setLayer(null)
          return
        }
        setLayer(previous => previous !== null
          && Math.abs(previous.left - next.left) < 0.5
          && Math.abs(previous.top - next.top) < 0.5
          && Math.abs(previous.width - next.width) < 0.5
          && Math.abs(previous.height - next.height) < 0.5
          ? previous
          : next)
      }
      resize = new ResizeObserver(measure)
      resize.observe(host)
      const mutations = new MutationObserver(measure)
      mutations.observe(host, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'src', 'data-sidebar-browser-frame'] })
      window.addEventListener('resize', measure)
      measure()
      return () => {
        window.removeEventListener('resize', measure)
        resize?.disconnect()
        mutations.disconnect()
      }
    }, [])

    useEffect(() => {
      if (webview === null) return
      const scroller = webview.parentElement
      if (device === null) {
        webview.style.width = ''
        webview.style.height = ''
        webview.style.flex = ''
        webview.style.minWidth = ''
        webview.style.minHeight = ''
        webview.style.margin = ''
        webview.style.borderRadius = ''
        webview.style.boxShadow = ''
        if (scroller !== null) {
          scroller.style.overflow = ''
          scroller.style.alignItems = ''
          scroller.style.padding = ''
          scroller.classList.remove('dm-deviceScroller')
        }
        return
      }
      webview.style.width = `${device.width}px`
      webview.style.height = `${device.height}px`
      webview.style.flex = '0 0 auto'
      webview.style.minWidth = '0'
      webview.style.minHeight = '0'
      webview.style.margin = '0 auto'
      webview.style.borderRadius = '8px'
      webview.style.boxShadow = '0 0 0 1px var(--dsw-alias-border-l1), 0 10px 30px rgba(0, 0, 0, 0.16)'
      if (scroller !== null) {
        scroller.style.overflow = 'auto'
        scroller.style.alignItems = 'flex-start'
        scroller.style.padding = '12px'
        scroller.classList.add('dm-deviceScroller')
      }
    }, [webview, device])

    return (
      <div className="dm-browserHost" ref={hostRef}>
        <style>{cssText}</style>
        <BrowserBody {...props} t={props.browserT} />
        {webview !== null && layer !== null ? (
          <DesignSurface
            sessionId={props.sessionId as string}
            t={props.t}
            webview={webview}
            url={url}
            title={title}
            viewport={layer}
            device={device}
            onDeviceChange={setDevice}
            toolbar={toolbar}
          />
        ) : null}
      </div>
    )
  }
}
