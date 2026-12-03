// The player's own API under a chosen load: each route's measured cost becomes the work of the server and the database
// (load.ts), and one run per route says its p99, availability and where it chokes.

import { bottleneck } from '../../sim/debrief'
import type { Bottleneck } from '../../sim/debrief'
import { runLevel } from '../../sim/engine'
import type { RunSummary } from '../../sim/engine'
import type { RequestMetrics } from '../exercise'
import { OFICINA_ARCH, loadLevel } from '../load'
import type { Sent } from './http'
import { buildOpenApi, templateFor } from './openapi'
import type { Route } from './runtime'

export interface Carga {
  id: string
  label: string
  rps: number
}

/** From a quiet day to a sale: one server holds the first, a light route the second, and nothing on one server the third. */
export const CARGAS: Carga[] = [
  { id: 'dia-comum', label: 'Dia comum', rps: 100 },
  { id: 'horario-de-pico', label: 'Horário de pico', rps: 300 },
  { id: 'black-friday', label: 'Black Friday', rps: 1000 },
]

export const P99_GOAL_MS = 200

export interface RouteCost {
  /** `GET /produtos/{id}`. */
  route: string
  cost: RequestMetrics
}

const isMetrics = (m: unknown): m is RequestMetrics =>
  !!m && ['queries', 'rowsRead', 'handlerMs'].every((k) => Number.isFinite((m as Record<string, unknown>)[k]))

/**
 * The cost of each route, from the newest request to it in the history (newest first), so a fix shows on the next send.
 * Requests that got no answer or a 404 say nothing about a route; requests from before costs were recorded are skipped.
 */
export function routeCosts(history: Sent[], routes?: Route[]): RouteCost[] {
  const { paths } = buildOpenApi({ title: '', routes, requests: history })
  const byRoute = new Map<string, RequestMetrics>()
  for (const h of history) {
    if (!h.status || h.status === 404 || !isMetrics(h.metrics)) continue
    const route = `${h.method} ${templateFor(paths, h.method, h.path)}`
    if (!byRoute.has(route)) byRoute.set(route, h.metrics)
  }
  return [...byRoute].map(([route, cost]) => ({ route, cost })).toSorted((a, b) => a.route.localeCompare(b.route))
}

export interface RouteRun extends RouteCost {
  summary: RunSummary
  /** The piece where the run hurt most (where requests waited longest, when nothing was lost). */
  neck?: Bottleneck
}

/** Each route alone at the load's rps on users → server → database, seed 1, so the same cost always gives the same numbers. */
export function runRoutes(costs: RouteCost[], carga: Carga): RouteRun[] {
  return costs.map((c) => {
    const { ticks, summary } = runLevel(OFICINA_ARCH, loadLevel({ id: c.route, load: { rps: carga.rps, p99Ms: P99_GOAL_MS, queriesPerRequest: 1 } }, c.cost), 1)
    return { ...c, summary, neck: bottleneck(OFICINA_ARCH, ticks) }
  })
}
