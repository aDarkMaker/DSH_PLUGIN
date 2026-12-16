import type { CloneProgressPhase } from './types.ts'

export interface ParsedCloneProgress {
  readonly phase: CloneProgressPhase
  readonly percent: number
}

const PHASES: readonly { readonly phase: CloneProgressPhase; readonly pattern: RegExp }[] = [
  { phase: 'preparing', pattern: /(?:Counting|Compressing) objects:\s*(\d+)%/gi },
  { phase: 'receiving', pattern: /Receiving objects:\s*(\d+)%/gi },
  { phase: 'resolving', pattern: /Resolving deltas:\s*(\d+)%/gi },
  { phase: 'updating', pattern: /Updating files:\s*(\d+)%/gi },
]

const RANGES: Readonly<Record<CloneProgressPhase, { readonly start: number; readonly end: number }>> = {
  preparing: { start: 0, end: 5 },
  receiving: { start: 5, end: 88 },
  resolving: { start: 88, end: 99 },
  updating: { start: 99, end: 100 },
}

export function parseGitProgress(text: string): ParsedCloneProgress | undefined {
  const clean = text.replace(/\u001b\[[0-?]*[ -/]*[@-~]/gu, '')
  let latest: { readonly index: number; readonly phase: CloneProgressPhase; readonly raw: number } | undefined
  for (const { phase, pattern } of PHASES) {
    for (const match of clean.matchAll(pattern)) {
      const index = match.index ?? 0
      if (latest !== undefined && index <= latest.index) continue
      latest = { index, phase, raw: Number(match[1]) }
    }
  }
  if (latest === undefined) return undefined
  const range = RANGES[latest.phase]
  const raw = Math.min(100, Math.max(0, latest.raw))
  return {
    phase: latest.phase,
    percent: Math.round(range.start + (range.end - range.start) * raw / 100),
  }
}
