export function workspacePath(root: string, relative: string): string {
  if (relative === '') return root
  const windows = /^[A-Za-z]:[\\/]/.test(root) || root.startsWith('\\\\')
  if (windows) {
    const base = root.replace(/[\\/]+$/, '').replaceAll('/', '\\')
    const child = relative.replaceAll('\\', '/').replaceAll('/', '\\')
    return `${base}\\${child}`
  }
  return `${root.replace(/\/+$/, '')}/${relative}`
}
