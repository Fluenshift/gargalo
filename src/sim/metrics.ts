// Numbers derived from a run for the console and the piece panel.

import type { TickResult } from './engine'
import { rpsAt } from './model'
import type { Level } from './model'

const SECONDS_PER_MONTH = 30 * 24 * 60 * 60

/**
 * Dollars per 1 million requests: monthly cost ÷ requests per month, taking a
 * month of traffic at the level's average rps. Undefined when there is no traffic.
 */
export function costPerMillion(monthlyCost: number, level: Level): number | undefined {
  let total = 0
  for (let t = 0; t < level.durationS; t++) total += rpsAt(level, t)
  const averageRps = level.durationS > 0 ? total / level.durationS : 0
  if (averageRps <= 0) return undefined
  return monthlyCost / ((averageRps * SECONDS_PER_MONTH) / 1_000_000)
}

/** Id of the node with the highest utilization in this second, if any is loaded. */
export function mostSaturated(tick: TickResult): string | undefined {
  let best: string | undefined
  let top = 0
  for (const [id, stats] of Object.entries(tick.nodes)) {
    if (stats.utilization > top) {
      top = stats.utilization
      best = id
    }
  }
  return best
}

/** "800 ms", "12,5 s", or `never` for an infinite time (nothing drains the backlog). */
export function waitLabel(ms: number, never = 'parada'): string {
  if (!Number.isFinite(ms)) return never
  if (ms < 1000) return `${Math.round(ms)} ms`
  return `${(ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`
}

export interface NodeSeries {
  load: number[]
  utilization: number[]
  dropRate: number[]
  latencyMs: number[]
  down: boolean[]
  /** Only for pieces that hold a backlog; undefined for the others. */
  backlog?: number[]
  waitMs?: number[]
  /** Only for copies of the data (replicas); undefined for the others. */
  lagMs?: number[]
  staleRate?: number[]
  /** Only for pieces whose hits vary (caches); undefined for the others. */
  hitRate?: number[]
  /** Only for queues with poison messages or a dead-letter queue; undefined for the others. */
  poison?: number[]
  deadLetters?: number[]
}

/** One piece's numbers per second of the run. Seconds where it did not exist count as idle. */
export function nodeSeries(ticks: TickResult[], nodeId: string): NodeSeries {
  const series: NodeSeries = { load: [], utilization: [], dropRate: [], latencyMs: [], down: [] }
  for (const tick of ticks) {
    const s = tick.nodes[nodeId]
    series.load.push(s?.load ?? 0)
    series.utilization.push(s?.utilization ?? 0)
    series.dropRate.push(s?.dropRate ?? 0)
    series.latencyMs.push(s?.latencyMs ?? 0)
    series.down.push(s?.down ?? false)
  }
  if (ticks.some((t) => t.nodes[nodeId]?.backlog !== undefined)) {
    series.backlog = ticks.map((t) => t.nodes[nodeId]?.backlog ?? 0)
    series.waitMs = ticks.map((t) => t.nodes[nodeId]?.waitMs ?? 0)
  }
  if (ticks.some((t) => t.nodes[nodeId]?.lagMs !== undefined)) {
    series.lagMs = ticks.map((t) => t.nodes[nodeId]?.lagMs ?? 0)
    series.staleRate = ticks.map((t) => t.nodes[nodeId]?.staleRate ?? 0)
  }
  if (ticks.some((t) => t.nodes[nodeId]?.hitRate !== undefined)) series.hitRate = ticks.map((t) => t.nodes[nodeId]?.hitRate ?? 0)
  if (ticks.some((t) => t.nodes[nodeId]?.poison !== undefined)) {
    series.poison = ticks.map((t) => t.nodes[nodeId]?.poison ?? 0)
    series.deadLetters = ticks.map((t) => t.nodes[nodeId]?.deadLetters ?? 0)
  }
  return series
}
