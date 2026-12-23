export type TabCloseCommand = 'close' | 'closeOthers' | 'closeLeft' | 'closeRight' | 'closeAll'

export function tabCloseTargets(
  tabs: readonly string[],
  path: string,
  command: TabCloseCommand,
): readonly string[] {
  if (command === 'close') return tabs.includes(path) ? [path] : []
  if (command === 'closeAll') return [...tabs]
  const index = tabs.indexOf(path)
  if (index < 0) return []
  if (command === 'closeOthers') return tabs.filter((_, candidate) => candidate !== index)
  if (command === 'closeLeft') return tabs.slice(0, index)
  return tabs.slice(index + 1)
}

export function nextActiveTab(
  tabs: readonly string[],
  active: string | null,
  closing: ReadonlySet<string>,
): string | null {
  if (active === null || !closing.has(active)) return active
  const index = tabs.indexOf(active)
  if (index < 0) return active
  for (let cursor = index + 1; cursor < tabs.length; cursor += 1) {
    const candidate = tabs[cursor]
    if (candidate !== undefined && !closing.has(candidate)) return candidate
  }
  for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
    const candidate = tabs[cursor]
    if (candidate !== undefined && !closing.has(candidate)) return candidate
  }
  return null
}
