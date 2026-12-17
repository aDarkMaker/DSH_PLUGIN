import type { GitCommit } from '../types.ts'

export interface GraphEdge {
  readonly path: string
  readonly color: number
}

export interface GraphLayoutRow {
  readonly commit: GitCommit
  readonly lane: number
  readonly edges: readonly GraphEdge[]
}

export interface GraphLayout {
  readonly rows: readonly GraphLayoutRow[]
  readonly width: number
}

const LANE_GAP = 11
const LEFT = 8
const CENTER_Y = 21
const BOTTOM_Y = 42

function xOf(lane: number): number {
  return LEFT + lane * LANE_GAP
}

export function layoutGraph(commits: readonly GitCommit[]): GraphLayout {
  const rows: GraphLayoutRow[] = []
  let lanes: (string | null)[] = []
  let maxLanes = 1

  for (const commit of commits) {
    let lane = lanes.indexOf(commit.hash)
    if (lane < 0) {
      lane = lanes.indexOf(null)
      if (lane < 0) {
        lane = lanes.length
        lanes.push(null)
      }
    }
    const before = [...lanes]
    const after = [...lanes]
    const [firstParent, ...extraParents] = commit.parents

    if (firstParent === undefined) {
      after[lane] = null
    } else if (before.some((hash, index) => index !== lane && hash === firstParent)) {
      after[lane] = null
    } else {
      after[lane] = firstParent
    }
    for (const parent of extraParents) {
      if (after.includes(parent)) continue
      const free = after.indexOf(null)
      if (free >= 0) after[free] = parent
      else after.push(parent)
    }

    const edges: GraphEdge[] = []
    for (let index = 0; index < Math.max(before.length, after.length); index += 1) {
      const had = before[index] !== null && before[index] !== undefined
      const has = after[index] !== null && after[index] !== undefined
      const x = xOf(index)
      if (had && has) edges.push({ path: `M ${x} 0 V ${BOTTOM_Y}`, color: index % 5 })
      else if (had) edges.push({ path: `M ${x} 0 V ${CENTER_Y}`, color: index % 5 })
    }
    for (const parent of commit.parents) {
      const target = after.indexOf(parent)
      if (target < 0) continue
      if (target === lane) {
        edges.push({ path: `M ${xOf(lane)} ${CENTER_Y} V ${BOTTOM_Y}`, color: lane % 5 })
      } else {
        const from = xOf(lane)
        const to = xOf(target)
        edges.push({
          path: `M ${from} ${CENTER_Y} C ${from} 32, ${to} 30, ${to} ${BOTTOM_Y}`,
          color: target % 5,
        })
      }
    }

    maxLanes = Math.max(maxLanes, lanes.length, after.length)
    rows.push({ commit, lane, edges })
    lanes = after
  }

  return {
    rows,
    width: Math.min(88, Math.max(20, 16 + (maxLanes - 1) * LANE_GAP)),
  }
}
