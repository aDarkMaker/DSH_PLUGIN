const { contextBridge, ipcRenderer, webUtils } = require('electron')

contextBridge.exposeInMainWorld('__gpsIdeDesktopDrag', {
  getPathForFile(file) {
    try {
      return webUtils.getPathForFile(file)
    } catch {
      return ''
    }
  },
  startDrag(paths) {
    if (!Array.isArray(paths)) return Promise.resolve(false)
    const valid = paths.filter(path => typeof path === 'string' && path.length > 0).slice(0, 100)
    if (valid.length === 0) return Promise.resolve(false)
    return ipcRenderer.invoke('gps-ide:drag-out', valid).then(() => true, () => false)
  },
})
