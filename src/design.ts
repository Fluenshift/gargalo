import type { Edge } from '@xyflow/react'
import type { LinkPolicy } from './LinkPanel'
import type { ComponentNode } from './NodeCard'
import type { Play } from './play'
import { parseDesign } from './savedDesign'
import { REGIONS, SPECS, regionOf } from './sim/model'
import type { ArchNode, Architecture, Kind, Level, Region } from './sim/model'

export const COLUMN: Record<Kind, number> = {
  client: 0,
  dns: 200,
  cdn: 200,
  limiter: 300,
  gateway: 400,
  lb: 400,
  server: 600,
  cache: 820,
  db: 1020,
  shard: 1020,
  queue: 820,
  worker: 1020,
  replica: 1240,
  payment: 820,
  storage: 400,
  topic: 820,
  search: 1240,
  files: 1020,
  function: 600,
}
/** Pieces that share a column with another start lower, so they don't land on top of it. */
export const FIRST_ROW: Partial<Record<Kind, number>> = {
  dns: -230,
  queue: 320,
  worker: 320,
  limiter: -110,
  gateway: 150,
  payment: -160,
  shard: -340,
  storage: -330,
  topic: 540,
  search: -220,
}
/** Height of the canvas band each region keeps: São Paulo on top, then Virgínia, then Frankfurt. */
export const REGION_BAND = 900
export const bandOf = (region: Region) => (Object.keys(REGIONS) as Region[]).indexOf(region)

export const designKey = (level: Level) => `gargalo:design:${level.id}`

export interface Design {
  nodes: ComponentNode[]
  edges: Edge[]
  /** Option picked for each code challenge of the level. */
  fixes?: Record<string, string>
}

export const NODE_SETTINGS = ['region', 'balance', 'ttl', 'weight', 'cacheTtl', 'jitter', 'dlq'] as const
export type NodeSettings = Pick<ArchNode, (typeof NODE_SETTINGS)[number]>

/** What a piece carries besides its kind (region, TTL, weight…), only the ones set. */
export function settingsOf(from: NodeSettings): NodeSettings {
  const out: Record<string, unknown> = {}
  for (const key of NODE_SETTINGS) if (from[key] !== undefined && from[key] !== false) out[key] = from[key]
  return out as NodeSettings
}

/** The level's starting architecture laid out in columns, pieces of the same kind stacked. */
export function freshDesign(arch: Architecture): Design {
  const nodes = arch.nodes.map((n): ComponentNode => {
    // Kinds that share a column with another (payment above the cache) keep their own row.
    const same = arch.nodes.filter((m) => m.kind === n.kind && regionOf(m) === regionOf(n))
    // Kinds with a row of their own stack downwards from it, so a column of workers stays below the database.
    const row = FIRST_ROW[n.kind]
    const offset = row === undefined ? 120 + (same.indexOf(n) - (same.length - 1) / 2) * 110 : row + same.indexOf(n) * 110
    const y = offset + bandOf(regionOf(n)) * REGION_BAND
    return {
      id: n.id,
      type: 'component',
      position: { x: COLUMN[n.kind], y },
      data: { kind: n.kind, ...settingsOf(n) },
      // The users and pieces run by another company stay on the drawing.
      ...(n.kind === 'client' || SPECS[n.kind].external ? { deletable: false } : {}),
    }
  })
  return {
    nodes,
    edges: arch.edges.map(({ source, target, ...policy }) => ({
      id: `${source}->${target}`,
      source,
      target,
      ...(Object.keys(policy).length ? { data: policy } : {}),
    })),
  }
}

export function loadDesign(play: Play): Design {
  if (play.shared) return play.shared
  if (play.free) return (play.free.design as Design | null) ?? freshDesign(play.start)
  const raw = readStorage(designKey(play.level))
  // Storage unavailable or holding something the board cannot draw: start from scratch.
  return (raw && parseDesign(raw, play.level)) || freshDesign(play.start)
}

export function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** Retries, backoff, breaker and idempotency key set on a link (kept in the edge's data). */
export const policyOf = (e: Edge): LinkPolicy => (e.data ?? {}) as LinkPolicy

export function toArchitecture(nodes: ComponentNode[], edges: Edge[]): Architecture {
  return {
    nodes: nodes.map((n) => ({ id: n.id, kind: n.data.kind, ...settingsOf(n.data) })),
    edges: edges.map((e) => ({ source: e.source, target: e.target, ...policyOf(e) })),
  }
}
