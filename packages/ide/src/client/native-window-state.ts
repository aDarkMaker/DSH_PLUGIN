import { useEffect, useState } from 'react'

export function useNativeFullscreen(native: boolean): boolean {
  const [fullscreen, setFullscreen] = useState(false)
  useEffect(() => {
    if (!native) return
    const bridge = window.__gpsIdeDesktopWindow
    if (bridge === undefined) return
    let active = true
    let version = 0
    const refresh = () => {
      const current = ++version
      void bridge.isFullscreen().then(value => {
        if (active && current === version) setFullscreen(value)
      }, () => {})
    }
    const off = bridge.onFullscreenChange(value => {
      version += 1
      if (active) setFullscreen(value)
    })
    window.addEventListener('resize', refresh)
    window.addEventListener('focus', refresh)
    refresh()
    return () => {
      active = false
      off()
      window.removeEventListener('resize', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [native])
  return native && fullscreen
}
