// Texts that state a fact about a phase must agree with what the phase computes (#321):
// a hand-written number that drifts from the traffic or the pieces fails here instead of reaching the player.
import { afterAll, describe, expect, it } from 'vitest'
import { stages } from './career'
import { INCIDENTS } from './incidents'
import { hints } from './sim/debrief'
import { runLevel } from './sim/engine'
import { REGION_RTT_MS, levelPieces, levelWork, rpsAt, botRpsAt } from './sim/model'
import type { Architecture, Level } from './sim/model'
import { startArchitecture } from './career'

const levels: Level[] = [...stages().map((s) => s.level), ...INCIDENTS]

/** "1.800 req/s" in a text, as numbers. */
const reqPerSecond = (text: string) => [...text.matchAll(/([\d.]+) req\/s/g)].map((m) => Number(m[1].replaceAll('.', '')))

/** Rates the briefing may quote: the traffic (with and without the bot), and what the pieces take as the level tunes them (and at 70%, the headroom rule). */
function quotable(level: Level): Set<number> {
  const seconds = Array.from({ length: level.durationS }, (_, t) => t)
  const rates = new Set<number>()
  for (const t of seconds) {
    rates.add(rpsAt(level, t))
    rates.add(botRpsAt(level, t))
    rates.add(rpsAt(level, t) + botRpsAt(level, t))
  }
  const capacities = Object.values(levelPieces(level)).map((spec) => spec.capacity)
  for (const n of level.nodeTweaks ?? []) if (n.capacity !== undefined) capacities.push(n.capacity)
  for (const c of capacities) if (Number.isFinite(c)) rates.add(c).add(c * 0.7)
  return rates
}

describe.each(levels.map((l) => [l.id, l] as const))('the briefing of %s', (_, level) => {
  it('quotes only req/s the traffic or the pieces really have', () => {
    const allowed = quotable(level)
    for (const n of reqPerSecond(level.briefing)) expect(allowed, `${n} req/s`).toContain(n)
  })
})

describe.each(levels.map((l) => [l.id, l] as const))('the money and time in the briefing of %s', (_, level) => {
  const pieces = Object.values(levelPieces(level))

  it('quotes only dollars the budget or a piece really costs', () => {
    const allowed = new Set([level.goals.maxCost, level.goals.thriftyCost, ...pieces.flatMap((p) => [p.cost, ...Object.values(p.ttlCost ?? {})])])
    for (const m of level.briefing.matchAll(/\$([\d.]+)/g)) expect(allowed, m[0]).toContain(Number(m[1].replaceAll('.', '').replace(/\.$/, '')))
  })

  it('quotes only milliseconds the goal or the pieces and regions really have', () => {
    const allowed = new Set([level.goals.maxP99Ms, ...pieces.map((p) => p.baseLatencyMs), ...Object.values(REGION_RTT_MS).flatMap((row) => Object.values(row))])
    for (const m of level.briefing.matchAll(/(\d+) ms/g)) expect(allowed, m[0]).toContain(Number(m[1]))
  })
})

describe('hints on every career phase', () => {
  let quoted = 0
  afterAll(() => expect(quoted, 'no phase produced a tip with a number: the test checks nothing').toBeGreaterThan(0))

  // The phase as the player first sees it, plus the dumbest working design when it starts empty.
  const naive = (start: Architecture): Architecture =>
    start.nodes.length > 1 ? start : { nodes: [...start.nodes, { id: 'server', kind: 'server' }], edges: [{ source: 'client', target: 'server' }] }

  it.each(stages().map((s) => [s.level.id, s] as const))('%s never quotes more load than the users and the bot send', (_, stage) => {
    const arch = naive(startArchitecture(stage))
    const { ticks, summary } = runLevel(arch, stage.level)
    const peak = Math.max(...ticks.map((t) => t.rps + t.botRps))
    const heavy = (kind: string) => levelWork(stage.level, arch).some((w) => w.factor !== 1 && w.kinds.includes(kind as never))
    for (const tip of hints(summary, ticks, arch, stage.level)) {
      // Weighted load is not req/s: where a kind of piece does heavier work, its tips must not quote it as such.
      if (arch.nodes.some((n) => heavy(n.kind))) expect(tip, tip).not.toContain('Conte cada servidor')
      quoted += reqPerSecond(tip).length
      for (const n of reqPerSecond(tip)) expect(n, tip).toBeLessThanOrEqual(Math.max(peak, 1) * 1.05 + 1)
    }
  })
})
