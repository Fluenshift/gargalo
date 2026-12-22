import { describe, expect, it } from 'vitest'
import { explainAvailability, explainP99 } from './explain'
import { runLevel } from './engine'
import type { Architecture, Level } from './model'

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

// Eight servers carry 1.800 req/s easily; the one database behind them takes 1.000.
const arch: Architecture = {
  nodes: [
    { id: 'client', kind: 'client' },
    { id: 'lb', kind: 'lb' },
    ...Array.from({ length: 8 }, (_, i) => ({ id: `server#${i}`, kind: 'server' as const })),
    { id: 'db', kind: 'db' },
  ],
  edges: [
    { source: 'client', target: 'lb' },
    ...Array.from({ length: 8 }, (_, i) => ({ source: 'lb', target: `server#${i}` })),
    ...Array.from({ length: 8 }, (_, i) => ({ source: `server#${i}`, target: 'db' })),
  ],
}
const tick = runLevel(arch, level).ticks[3]

describe('explainP99', () => {
  it('puts the saturated database first and says the queue grows there', () => {
    const [first] = explainP99(arch, level, tick)
    expect(first.id).toBe('db')
    expect(first.text).toMatch(/^Banco de dados: \d+ ms por pedido, \d+% de uso\. Passou de 80%/)
    expect(first.text).toContain('cache')
  })

  it('says a slow piece with room to spare is not queueing', () => {
    const calm = runLevel(arch, { ...level, traffic: [{ from: 0, rps: 100 }] }).ticks[3]
    expect(explainP99(arch, level, calm)[0].text).toContain('com folga')
  })
})

describe('explainAvailability', () => {
  it('names the piece that lost requests and why', () => {
    const [first] = explainAvailability(arch, tick)
    expect(first.id).toBe('db')
    expect(first.text).toMatch(/^Banco de dados perdeu [\d.]+ req\/s: passou da capacidade/)
  })

  it('has nothing to blame when nothing was lost', () => {
    const calm = runLevel(arch, { ...level, traffic: [{ from: 0, rps: 100 }] }).ticks[3]
    expect(explainAvailability(arch, calm)).toEqual([])
  })
})
