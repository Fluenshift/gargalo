// The back-of-the-envelope guess before a phase (#322): how many servers, and which piece gives out first.
// It is checked against what the simulation showed, apart from the phase's stars.

import { count } from './format'
import { bottleneck, HEADROOM } from './sim/debrief'
import type { TickResult } from './sim/engine'
import { SPECS, levelPieces } from './sim/model'
import type { Architecture, Kind, Level } from './sim/model'

/** A guess counts as right when it is within this share of the real number (same order of magnitude, as in an interview). */
export const TOLERANCE = 0.5

export interface Estimate {
  servers: number
  bottleneck: Kind
}

/** What is kept per phase: the guess, or that the player chose to skip it; and whether it was right once the phase was won. */
export interface SavedEstimate {
  guess?: Estimate
  skipped?: boolean
  hit?: boolean
}

export const estimateKey = (level: Level) => `gargalo:estimativa:${level.id}`

export function loadEstimate(raw: string | null): SavedEstimate | null {
  try {
    const v: unknown = JSON.parse(raw ?? 'null')
    if (typeof v !== 'object' || v === null) return null
    const { guess, skipped, hit } = v as Record<string, unknown>
    const g = guess as Record<string, unknown> | undefined
    const validGuess = !!g && Number.isInteger(g.servers) && (g.servers as number) >= 1 && typeof g.bottleneck === 'string' && g.bottleneck in SPECS
    if (!validGuess && skipped !== true) return null
    return { ...(validGuess ? { guess: g as unknown as Estimate } : { skipped: true }), ...(typeof hit === 'boolean' ? { hit } : {}) }
  } catch {
    return null
  }
}

export interface EstimateVerdict {
  /** Servers the run's worst second called for, counting each as `perServer` of its capacity. */
  needed: number
  peak: number
  perServer: number
  serversOk: boolean
  /** The piece that hurt the run most, when something did. */
  real?: Kind
  bottleneckOk: boolean
  /** The guess was right on both counts. */
  hit: boolean
}

/** The servers the run's busiest second needed, leaving the headroom the briefings teach; and the piece that gave out. */
export function checkEstimate(guess: Estimate, level: Level, arch: Architecture, ticks: TickResult[]): EstimateVerdict {
  const servers = arch.nodes.filter((n) => n.kind === 'server').map((n) => n.id)
  const peak = Math.max(0, ...ticks.map((t) => servers.reduce((sum, id) => sum + (t.nodes[id]?.load ?? 0), 0)))
  const perServer = levelPieces(level).server.capacity * (1 - HEADROOM)
  const needed = Math.max(1, Math.ceil(peak / perServer))
  const serversOk = Math.abs(guess.servers - needed) <= needed * TOLERANCE
  const real = bottleneck(arch, ticks)?.kind
  const bottleneckOk = real === guess.bottleneck
  return { needed, peak, perServer, serversOk, real, bottleneckOk, hit: serversOk && bottleneckOk }
}

/** The sum behind the number, in the work units the simulation uses (a heavy request weighs more than one req/s). */
export const mathOf = (v: EstimateVerdict) =>
  `${count(v.peak)} de carga no pior segundo ÷ ${count(v.perServer)} por servidor (a capacidade com ${Math.round(HEADROOM * 100)}% de folga) = ${v.needed}`
