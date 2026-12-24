import { describe, expect, it } from 'vitest'
import { checkEstimate, estimateKey, loadEstimate, mathOf } from './estimate'
import { runLevel } from './sim/engine'
import type { Architecture, Level } from './sim/model'

const level: Level = {
  id: 't',
  title: 't',
  briefing: '',
  durationS: 5,
  mix: { static: 0, read: 1, write: 0 },
  traffic: [{ from: 0, rps: 1800 }],
  failures: [],
  goals: { minAvailability: 0.99, maxP99Ms: 1000, maxCost: 10_000 },
}
// 1.800 req/s on 4 servers (400 each) and one database that takes 1.000: the database gives out.
const arch: Architecture = {
  nodes: [
    { id: 'client', kind: 'client' },
    { id: 'lb', kind: 'lb' },
    ...[1, 2, 3, 4].map((i) => ({ id: `s${i}`, kind: 'server' as const })),
    { id: 'db', kind: 'db' },
  ],
  edges: [
    { source: 'client', target: 'lb' },
    ...[1, 2, 3, 4].flatMap((i) => [
      { source: 'lb', target: `s${i}` },
      { source: `s${i}`, target: 'db' },
    ]),
  ],
}
const { ticks } = runLevel(arch, level)

describe('checkEstimate', () => {
  it('counts the servers the busiest second needs at 70% of their capacity', () => {
    const v = checkEstimate({ servers: 7, bottleneck: 'db' }, level, arch, ticks)
    // 1.800 / (400 × 0,7) = 6,4 → 7
    expect(v.needed).toBe(7)
    expect(mathOf(v)).toBe('1.800 de carga no pior segundo ÷ 280 por servidor (a capacidade com 30% de folga) = 7')
    expect(v.real).toBe('db')
    expect(v.hit).toBe(true)
  })

  it('accepts a guess within 50% of the number and rejects the rest', () => {
    const ok = (servers: number) => checkEstimate({ servers, bottleneck: 'db' }, level, arch, ticks).serversOk
    expect([ok(3), ok(4), ok(10), ok(11), ok(2)]).toEqual([false, true, true, false, false])
  })

  it('checks the piece apart from the number', () => {
    const v = checkEstimate({ servers: 7, bottleneck: 'server' }, level, arch, ticks)
    expect(v.serversOk).toBe(true)
    expect(v.bottleneckOk).toBe(false)
    expect(v.hit).toBe(false)
  })
})

describe('loadEstimate', () => {
  it('reads a guess, a skip and the stamp, and drops anything else', () => {
    expect(loadEstimate('{"guess":{"servers":4,"bottleneck":"db"},"hit":true}')).toEqual({ guess: { servers: 4, bottleneck: 'db' }, hit: true })
    expect(loadEstimate('{"skipped":true}')).toEqual({ skipped: true })
    for (const bad of [null, '', '{', '[]', '{"guess":{"servers":0,"bottleneck":"db"}}', '{"guess":{"servers":2,"bottleneck":"nope"}}', '{"hit":true}'])
      expect(loadEstimate(bad)).toBeNull()
  })

  it('keeps one key per phase', () => {
    expect(estimateKey(level)).toBe('gargalo:estimativa:t')
  })
})
