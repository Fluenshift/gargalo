// Why a meter reads what it reads: the pieces behind the p99 and the lost requests in one second.

import { count, ms, pct } from '../format'
import { nodeName } from './debrief'
import type { TickResult } from './engine'
import type { Architecture, Level } from './model'

export interface Culprit {
  id: string
  text: string
}

/** Above this use a piece queues, and the queue is what stretches the slowest requests. */
const BUSY = 0.8
const MAX_SHOWN = 3

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** The pieces where a request spent the most time this second, slowest first. */
export function explainP99(arch: Architecture, level: Level, tick: TickResult): Culprit[] {
  const cached = arch.nodes.some((n) => n.kind === 'cache')
  return arch.nodes
    .filter((n) => (tick.nodes[n.id]?.latencyMs ?? 0) > 0)
    .sort((a, b) => tick.nodes[b.id].latencyMs - tick.nodes[a.id].latencyMs)
    .slice(0, MAX_SHOWN)
    .map((n) => {
      const s = tick.nodes[n.id]
      const head = `${capitalize(nodeName(arch, n.id))}: ${ms(s.latencyMs)} por pedido, ${Math.round(s.utilization * 100)}% de uso.`
      if (s.utilization <= BUSY) return { id: n.id, text: `${head} Está com folga: o tempo é do trabalho dela, não de fila.` }
      const tip = n.kind === 'db' && level.mix.read >= 0.5 && !cached ? ' Um cache na frente das leituras alivia.' : ''
      return { id: n.id, text: `${head} Passou de 80%: o pedido espera na fila e puxa o p99 para cima.${tip}` }
    })
}

/** The pieces that lost requests this second, the biggest loss first. */
export function explainAvailability(arch: Architecture, tick: TickResult): Culprit[] {
  return arch.nodes
    .filter((n) => (tick.nodes[n.id]?.lost ?? 0) >= 0.5)
    .sort((a, b) => tick.nodes[b.id].lost - tick.nodes[a.id].lost)
    .slice(0, MAX_SHOWN)
    .map((n) => {
      const s = tick.nodes[n.id]
      const why = s.down ? 'estava fora do ar' : s.dropRate > 0 ? `passou da capacidade (${pct(s.utilization)} de uso)` : 'falhou ou recusou de propósito'
      return { id: n.id, text: `${capitalize(nodeName(arch, n.id))} perdeu ${count(s.lost)} req/s: ${why}.` }
    })
}
