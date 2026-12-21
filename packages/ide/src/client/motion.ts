export const TREE_OPEN_MS = 180
export const TREE_CLOSE_MS = 140
export const TREE_SETTLE_MS = 220

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
}
