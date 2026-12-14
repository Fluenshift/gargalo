// A design saved in localStorage is untrusted: an older version of the game,
// another tab or a hand edit may have left something the board cannot draw.

import {
  CACHE_TTLS,
  DEFAULT_CACHE_TTL,
  DEFAULT_TTL,
  DEFAULT_WEIGHT,
  MAX_RETRIES,
  PROTOCOLS,
  REGIONS,
  SPECS,
  TTLS,
  WEIGHTS,
  canConnect,
  protocolRefusal,
} from './sim/model'
import type { Architecture, Balance, CacheTtl, Kind, Level, Protocol, Region, Setting, Ttl, Weight } from './sim/model'

/** Most pieces and links one drawing may have. */
export const MAX_NODES = 300
export const MAX_EDGES = 600

export interface SavedNode {
  id: string
  type: 'component'
  position: { x: number; y: number }
  data: { kind: Kind; region?: Region; balance?: Balance; ttl?: Ttl; weight?: Weight; cacheTtl?: CacheTtl; jitter?: boolean; dlq?: boolean }
  deletable?: boolean
}

export interface SavedEdge {
  id: string
  source: string
  target: string
  data?: { retries?: number; backoff?: boolean; breaker?: boolean; idempotent?: boolean; protocol?: Protocol }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

const isRegion = (v: unknown): v is Region => typeof v === 'string' && Object.hasOwn(REGIONS, v)

const isProtocol = (v: unknown): v is Protocol => typeof v === 'string' && Object.hasOwn(PROTOCOLS, v)

const isBalance = (v: unknown): v is Balance => v === 'round-robin' || v === 'least-conn' || v === 'hash'

const isTtl = (v: unknown): v is Ttl => TTLS.includes(v as Ttl)

const isKind = (v: unknown): v is Kind => typeof v === 'string' && Object.hasOwn(SPECS, v)

const isWeight = (v: unknown): v is Weight => WEIGHTS.includes(v as Weight)

const isCacheTtl = (v: unknown): v is CacheTtl => CACHE_TTLS.includes(v as CacheTtl)

/** Whether pieces of this kind take the setting. */
const takes = (kind: Kind, setting: Setting) => SPECS[kind].settings?.includes(setting) ?? false

/**
 * Keeps the picks that name a string option. With the level at hand, only known
 * challenge ids and their own option ids survive; without it, `levelWork` ignores unknown ones.
 */
function parseFixes(value: unknown, level?: Level): Record<string, string> | undefined {
  if (!isObject(value)) return undefined
  const fixes: Record<string, string> = {}
  for (const [challenge, option] of Object.entries(value)) {
    if (typeof option !== 'string') continue
    if (level && !level.code?.some((c) => c.id === challenge && c.options.some((o) => o.id === option))) continue
    fixes[challenge] = option
  }
  return Object.keys(fixes).length ? fixes : undefined
}

/** The saved design, or null when it is not one the board can draw. */
export function parseDesign(raw: string, level?: Level): { nodes: SavedNode[]; edges: SavedEdge[]; fixes?: Record<string, string> } | null {
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isObject(value) || !Array.isArray(value.nodes) || !Array.isArray(value.edges)) return null

  const nodes: SavedNode[] = []
  for (const n of value.nodes) {
    if (!isObject(n) || typeof n.id !== 'string' || !isObject(n.position) || !isObject(n.data)) return null
    const { x, y } = n.position
    if (!Number.isFinite(x) || !Number.isFinite(y) || !isKind(n.data.kind)) return null
    const kind = n.data.kind
    nodes.push({
      id: n.id,
      type: 'component',
      position: { x: x as number, y: y as number },
      // Global pieces (users, DNS) sit in no region; a bad region is dropped.
      data: {
        kind,
        ...(isRegion(n.data.region) && !SPECS[kind].global ? { region: n.data.region } : {}),
        // Only pieces that divide traffic have a balance, and round robin is the default, not stored.
        ...(isBalance(n.data.balance) && n.data.balance !== 'round-robin' && SPECS[kind].balances ? { balance: n.data.balance } : {}),
        // Only pieces with a TTL keep one, and the default is not stored.
        ...(isTtl(n.data.ttl) && n.data.ttl !== DEFAULT_TTL && SPECS[kind].ttlCost ? { ttl: n.data.ttl } : {}),
        // Weights, a cache's TTL and jitter and a queue's dead-letter queue stay only on the kinds that take them.
        ...(isWeight(n.data.weight) && n.data.weight !== DEFAULT_WEIGHT && takes(kind, 'weight') ? { weight: n.data.weight } : {}),
        ...(isCacheTtl(n.data.cacheTtl) && n.data.cacheTtl !== DEFAULT_CACHE_TTL && takes(kind, 'cacheTtl') ? { cacheTtl: n.data.cacheTtl } : {}),
        ...(n.data.jitter === true && takes(kind, 'cacheTtl') ? { jitter: true } : {}),
        ...(n.data.dlq === true && takes(kind, 'dlq') ? { dlq: true } : {}),
      },
      ...(kind === 'client' || SPECS[kind].external ? { deletable: false } : {}),
    })
  }
  const ids = new Set(nodes.map((n) => n.id))
  if (ids.size !== nodes.length || !nodes.some((n) => n.data.kind === 'client')) return null
  // Past the most a kind allows (one users node, one primary database), the first ones stay.
  const count = new Map<Kind, number>()
  const kept = nodes.filter((n) => {
    const seen = (count.get(n.data.kind) ?? 0) + 1
    count.set(n.data.kind, seen)
    return seen <= (SPECS[n.data.kind].maxCount ?? Infinity)
  })

  const edges: SavedEdge[] = []
  for (const e of value.edges) {
    if (!isObject(e) || typeof e.source !== 'string' || typeof e.target !== 'string') return null
    if (!ids.has(e.source) || !ids.has(e.target)) return null
    const data = isObject(e.data) ? e.data : {}
    const policy: NonNullable<SavedEdge['data']> = {}
    if (Number.isInteger(data.retries) && (data.retries as number) >= 0 && (data.retries as number) <= MAX_RETRIES) policy.retries = data.retries as number
    if (data.backoff === true) policy.backoff = true
    if (data.breaker === true) policy.breaker = true
    if (data.idempotent === true) policy.idempotent = true
    // REST is the default and is not stored; a protocol the link cannot use falls back to it.
    if (isProtocol(data.protocol) && data.protocol !== 'rest') {
      const source = nodes.find((n) => n.id === e.source)!.data.kind
      const target = nodes.find((n) => n.id === e.target)!.data.kind
      if (!protocolRefusal(source, target, data.protocol)) policy.protocol = data.protocol
    }
    edges.push({
      id: typeof e.id === 'string' ? e.id : `${e.source}->${e.target}`,
      source: e.source,
      target: e.target,
      ...(Object.keys(policy).length ? { data: policy } : {}),
    })
  }
  const fixes = parseFixes(value.fixes, level)
  // Only links the board itself would draw come back: allowed between the two kinds, one per
  // pair, no more than the source takes, and open in the picked code.
  const drawn: Architecture = { nodes: kept.map((n) => ({ id: n.id, kind: n.data.kind })), edges: [], ...(fixes ? { fixes } : {}) }
  const drawable = edges.filter((e) => {
    if (!canConnect(drawn, e.source, e.target, level)) return false
    drawn.edges.push({ source: e.source, target: e.target })
    return true
  })
  return { nodes: kept, edges: drawable, ...(fixes ? { fixes } : {}) }
}
