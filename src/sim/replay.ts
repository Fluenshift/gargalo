// The outage frame by frame: each piece's use per second and which one failed first.
// Reads the ticks the run already produced, it never simulates again.

import type { NodeStats, TickResult } from './engine'
import type { Architecture } from './model'

/** Same line as the debrief: a piece dropping more than this share is saturated. */
const DROPPING = 0.001
/** Without drops or downtime, the first piece past this use is where the queue starts (same line as the p99 explanation). */
const BUSY = 0.8

/** What a piece did first: dropped load, went down, or just passed 80% use. */
export type Reason = 'drops' | 'down' | 'busy'
const REASONS: Reason[] = ['drops', 'down', 'busy']

export interface ReplayRow {
  id: string
  /** Use of the piece in each second, 0 to above 1. */
  utilization: number[]
  /** Whether the piece was out of service in each second. */
  down: boolean[]
  /** Requests waiting inside the piece in each second, for pieces that hold a backlog. */
  backlog?: number[]
}

export interface Replay {
  seconds: number
  rows: ReplayRow[]
  /** Share of requests answered in each second. */
  availability: number[]
  /**
   * The first piece to show the strongest sign the run has (drops, then down, then busy), the second
   * it did, and how many other pieces showed it that second (a region going out takes many at once).
   */
  first?: { id: string; t: number; reason: Reason; others: number }
}

/** Whether a piece, in a second, shows the sign `reason` names. */
export function shows(reason: Reason, s: NodeStats): boolean {
  if (reason === 'down') return s.down
  return !s.down && (reason === 'drops' ? s.dropRate > DROPPING : s.utilization > BUSY)
}

export function replay(arch: Architecture, ticks: TickResult[]): Replay {
  const rows = arch.nodes
    .filter((n) => n.kind !== 'client' && ticks.some((t) => t.nodes[n.id]))
    .map((n): ReplayRow => {
      const hasBacklog = ticks.some((t) => t.nodes[n.id]?.backlog !== undefined)
      return {
        id: n.id,
        utilization: ticks.map((t) => t.nodes[n.id]?.utilization ?? 0),
        down: ticks.map((t) => t.nodes[n.id]?.down ?? false),
        ...(hasBacklog ? { backlog: ticks.map((t) => t.nodes[n.id]?.backlog ?? 0) } : {}),
      }
    })
  const first = REASONS.map((reason) => firstBy(rows, ticks, reason)).find(Boolean)
  return { seconds: ticks.length, rows, availability: ticks.map((t) => (t.rps > 0 ? t.served / t.rps : 1)), first }
}

/** The first second any piece shows `reason`: the piece showing it the most, and how many others do too. */
function firstBy(rows: ReplayRow[], ticks: TickResult[], reason: Reason): Replay['first'] {
  const degree = (s: NodeStats) => (reason === 'drops' ? s.dropRate : reason === 'busy' ? s.utilization : 0)
  for (let t = 0; t < ticks.length; t++) {
    const hit = rows.filter((row) => ticks[t].nodes[row.id] && shows(reason, ticks[t].nodes[row.id]))
    if (!hit.length) continue
    const top = hit.reduce((best, row) => (degree(ticks[t].nodes[row.id]) > degree(ticks[t].nodes[best.id]) ? row : best))
    return { id: top.id, t, reason, others: hit.length - 1 }
  }
}
