import { describe, expect, it } from 'vitest'
import { LEVELS } from '../levels'
import { ALTERNATIVES } from '../alternatives'
import { bottleneck, debrief, hints, lostByReason, nodeName, timeline } from './debrief'
import { runLevel } from './engine'
import { mostSaturated } from './metrics'
import type { Architecture, Kind, Level } from './model'

function arch(edges: [string, string][]): Architecture {
  const ids = [...new Set(edges.flat())]
  return {
    nodes: ids.map((id) => ({ id, kind: id.split('#')[0] as Kind })),
    edges: edges.map(([source, target]) => ({ source, target })),
  }
}

function lbServers(servers: number, downstream: string[]): Architecture {
  const edges: [string, string][] = [['client', 'lb']]
  for (let i = 0; i < servers; i++) edges.push(['lb', `server#${i}`], [`server#${i}`, downstream[0]])
  for (let i = 1; i < downstream.length; i++) edges.push([downstream[i - 1], downstream[i]])
  return arch(edges)
}

const spike: Level = {
  id: 't',
  title: 't',
  briefing: '',
  durationS: 10,
  mix: { static: 0, read: 1, write: 0 },
  traffic: [
    { from: 0, rps: 300 },
    { from: 4, rps: 900 },
  ],
  failures: [{ kind: 'server', index: 0, from: 6, to: 8 }],
  goals: { minAvailability: 0.99, maxP99Ms: 1000, maxCost: 10_000 },
}

describe('timeline', () => {
  const a = lbServers(3, ['db'])
  const events = timeline(a, runLevel(a, spike).ticks)
  const at = (t: number) => events.filter((e) => e.t === t).map((e) => e.text)

  it('reports traffic changes with the multiplier', () => {
    expect(at(4)).toContain('O tráfego subiu de 300 para 900 req/s (3×).')
  })

  it('reports a piece going down and coming back', () => {
    expect(at(6)).toContain('Servidor 1 caiu.')
    expect(at(8)).toContain('Servidor 1 voltou.')
  })

  it('groups pieces of one kind that hit the limit in the same second', () => {
    // With one server down, 900 req/s over two servers is 450 each: above 400.
    expect(at(6)).toContain('2 servidores passaram do limite e começaram a descartar requisições.')
  })

  it('reports a piece running hot before it drops', () => {
    // 900 over three servers is 300 each (75%); the db at 900 of 1000 is 90%.
    expect(events.some((e) => e.text.startsWith('Banco de dados passou de 90%'))).toBe(false)
    const hotDb = timeline(a, runLevel(a, { ...spike, traffic: [{ from: 0, rps: 950 }], failures: [] }).ticks)
    expect(hotDb.map((e) => e.text)).toContain('Banco de dados passou de 90% de utilização; a fila começa a crescer.')
  })

  it('reports missing connections', () => {
    const broken = arch([['client', 'server']])
    const texts = timeline(broken, runLevel(broken, spike).ticks).map((e) => e.text)
    expect(texts.some((t) => t.includes('falta uma ligação'))).toBe(true)
  })

  it('reports a cache whose keys expired together', () => {
    const c = lbServers(2, ['cache', 'db'])
    const loaded: Level = { ...spike, failures: [], traffic: [{ from: 0, rps: 300 }], durationS: 12, cacheFilledAt: -50 }
    const texts = timeline(c, runLevel(c, loaded).ticks).filter((e) => e.t === 10)
    expect(texts.map((e) => e.text)).toContain('As chaves do cache venceram juntas: o acerto caiu para 0% e as leituras foram ao banco.')
  })

  it('reports poison coming back to the queue, or going to the dead-letter queue', () => {
    const q = arch([
      ['client', 'server'],
      ['server', 'queue'],
      ['queue', 'worker'],
      ['worker', 'db'],
    ])
    const poisoned: Level = { ...spike, failures: [], mix: { static: 0, read: 0, write: 1 }, traffic: [{ from: 0, rps: 100 }], poison: { share: 0.1 } }
    expect(timeline(q, runLevel(q, poisoned).ticks).map((e) => e.text)).toContain(
      'Uma mensagem envenenada falhou e voltou para a frente da fila de mensagens: sem limite de tentativas, ela volta para sempre.',
    )
    const dlq = { ...q, nodes: q.nodes.map((n) => (n.kind === 'queue' ? { ...n, dlq: true } : n)) }
    expect(timeline(dlq, runLevel(dlq, poisoned).ticks).map((e) => e.text)).toContain(
      'Fila de mensagens mandou a primeira mensagem envenenada para a fila morta, depois de 3 tentativas.',
    )
  })

  it('is sorted by second', () => {
    expect(events.map((e) => e.t)).toEqual([...events.map((e) => e.t)].sort((x, y) => x - y))
  })
})

describe('bottleneck', () => {
  it('points at the piece that refused load', () => {
    const a = lbServers(2, ['db'])
    expect(bottleneck(a, runLevel(a, { ...spike, failures: [] }).ticks)).toMatchObject({ kind: 'server', reason: 'drops' })
  })

  it('points at an offline piece with nothing to take over', () => {
    const a = arch([
      ['client', 'server'],
      ['server', 'db'],
    ])
    const level = { ...spike, traffic: [{ from: 0, rps: 300 }] }
    expect(bottleneck(a, runLevel(a, level).ticks)).toMatchObject({ kind: 'server', reason: 'down' })
  })

  it('points at the rate limiter when it only turned users away', () => {
    const a = arch([
      ['client', 'limiter'],
      ['limiter', 'server'],
      ['server', 'db'],
    ])
    const result = bottleneck(a, runLevel(a, { ...spike, traffic: [{ from: 0, rps: 600 }], failures: [] }).ticks)
    expect(result).toMatchObject({ kind: 'limiter', reason: 'limited' })
    expect(result!.lost).toBeCloseTo(10 * (600 - 0.8 * 400))
  })

  it('counts requests, not the extra work a bug puts on each of them', () => {
    const level = LEVELS.find((l) => l.id === 'pedidos-em-loop')!
    const { ticks } = runLevel(level.start!, level)
    const neck = bottleneck(level.start!, ticks)!
    expect(neck.kind).toBe('db')
    expect(neck.lost).toBeLessThan(ticks.reduce((s, t) => s + t.rps, 0))
  })

  it('falls back to the piece closest to its limit when nothing was lost, the one the console calls most loaded', () => {
    // Saiu no jornal with four servers: each server is slower than the bank, but the bank is busier.
    const level = LEVELS.find((l) => l.id === 'primeiro-deploy')!
    const a = lbServers(4, ['db'])
    const { ticks } = runLevel(a, level)
    const result = bottleneck(a, ticks)
    expect(result).toMatchObject({ kind: 'db', reason: 'busiest', lost: 0 })
    expect(a.nodes.find((n) => n.id === mostSaturated(ticks.at(-1)!))!.kind).toBe('db')
    expect(result!.peak).toBeCloseTo(0.63, 2)
  })

  it('blames no piece when requests were lost to a missing link', () => {
    // Colocar no ar with the server and no bank: reads and writes have nowhere to go.
    const level = LEVELS.find((l) => l.id === 'colocar-no-ar')!
    const a = arch([['client', 'server']])
    const { ticks, summary } = runLevel(a, level)
    expect(summary.failed.noRoute).toBeGreaterThan(0)
    expect(bottleneck(a, ticks)).toBeUndefined()
  })
})

describe('nodeName', () => {
  it('numbers pieces only when there are several of a kind', () => {
    const a = lbServers(2, ['db'])
    expect(nodeName(a, 'server#1')).toBe('servidor 2')
    expect(nodeName(a, 'db')).toBe('banco de dados')
  })
})

describe('alternatives', () => {
  it('names a version with a bug apart from a piece out of capacity', () => {
    const a = lbServers(2, ['db'])
    const buggy: Level = { ...spike, failures: [], traffic: [{ from: 0, rps: 300 }], nodeTweaks: [{ id: 'server#0', flaky: 0.5 }] }
    expect(bottleneck(a, runLevel(a, buggy).ticks)).toMatchObject({ kind: 'server', reason: 'flaky' })
  })

  it('every level has at least one commented alternative', () => {
    for (const level of LEVELS) expect(ALTERNATIVES[level.id]?.length ?? 0).toBeGreaterThan(0)
  })
})

describe('debrief', () => {
  const run = (a: Architecture, level: Level) => {
    const { ticks, summary } = runLevel(a, level)
    return { ticks, summary, ...debrief(a, ticks, summary, level) }
  }
  const calm: Level = { ...spike, failures: [], traffic: [{ from: 0, rps: 100 }] }

  it('has nothing to say about a clean run, except the closest piece', () => {
    const r = run(lbServers(3, ['db']), calm)
    expect(r.tips).toEqual([])
    expect(r.neck?.reason).toBe('busiest')
    expect(r.neckText).toContain('Nada se perdeu')
  })

  it('hints at a missing link', () => {
    expect(run(arch([['client', 'server']]), spike).tips[0]).toContain('não tinham para onde ir')
  })

  it('hints at capacity, and names the piece that refused load', () => {
    const r = run(
      arch([
        ['client', 'server'],
        ['server', 'db'],
      ]),
      { ...calm, traffic: [{ from: 0, rps: 5000 }] },
    )
    expect(r.tips).toContain(
      'Servidor recebe 5.000 req/s e aguenta 400: faltam 4.600 req/s. Conte cada servidor como 280 req/s, com 30% de folga, para ver quantos precisa.',
    )
    expect(r.neck?.reason).toBe('drops')
    expect(r.neckText).toMatch(/^Descartou [\d.]+ requisições por excesso de carga\.$/)
  })

  it('points an overloaded database with repeated reads at a cache, with the numbers', () => {
    const level: Level = { ...calm, mix: { static: 0, read: 1, write: 0 }, traffic: [{ from: 0, rps: 1800 }] }
    const tips = run(lbServers(8, ['db']), level).tips
    expect(tips).toEqual([
      'Banco de dados recebe 1.800 req/s e aguenta 1.000: ponha uma peça que guarde respostas na frente dele, porque as mesmas leituras se repetem.',
    ])
    // With a cache already there, the line stops suggesting one.
    const cached = run(lbServers(8, ['cache', 'db']), { ...level, tweaks: { cache: { serves: { read: 0 } } } }).tips
    expect(cached.join(' ')).toContain('reduza o que chega até ela')
    expect(cached.join(' ')).not.toContain('guarde respostas')
  })

  it('tells saturated servers how many req/s are missing and the headroom rule, and names every saturated kind', () => {
    const level: Level = { ...calm, mix: { static: 0, read: 1, write: 0 }, traffic: [{ from: 0, rps: 1800 }] }
    const tips = run(lbServers(3, ['db']), level).tips
    expect(tips).toEqual([
      '3 servidores recebem 1.800 req/s e aguentam 1.200: faltam 600 req/s. Conte cada servidor como 280 req/s, com 30% de folga, para ver quantos precisa.',
      'Banco de dados recebe 1.200 req/s e aguenta 1.000: ponha uma peça que guarde respostas na frente dele, porque as mesmas leituras se repetem.',
    ])
  })

  it('drops the req/s and the counting rule where each request weighs more than one', () => {
    const level: Level = {
      ...calm,
      mix: { static: 0, read: 1, write: 0 },
      traffic: [{ from: 0, rps: 1800 }],
      work: [{ kinds: ['server'], classes: ['read'], factor: 4 }],
    }
    const line = run(lbServers(3, ['db']), level).tips.find((t) => t.startsWith('3 servidores'))
    expect(line).toContain('cada requisição pesa mais aqui')
    expect(line).not.toContain('req/s')
    expect(line).not.toContain('280')
  })

  it('points at the balancer, not at buying servers, when siblings sit idle', () => {
    const a = lbServers(4, ['db'])
    a.nodes = a.nodes.map((n) => (n.id === 'server#0' ? { ...n, weight: 10 } : n.kind === 'server' ? { ...n, weight: 1 } : n))
    const level: Level = { ...calm, mix: { static: 0, read: 1, write: 0 }, traffic: [{ from: 0, rps: 800 }] }
    const line = run(a, level).tips.find((t) => t.startsWith('Servidor'))
    expect(line).toContain('a carga está desigual')
    expect(line).not.toContain('280')
  })

  it('points slow writes at a queue, and stays generic once there is one', () => {
    const a = lbServers(3, ['db'])
    const level: Level = { ...calm, mix: { static: 0, read: 0.4, write: 0.6 } }
    const { ticks, summary } = runLevel(a, level)
    const slow = { ...summary, p99Ms: 739, passed: { ...summary.passed, p99: false } }
    expect(hints(slow, ticks, a, level)).toEqual([expect.stringContaining('o p99 foi de 739 ms para uma meta de 1000 ms')])
    expect(hints(slow, ticks, a, level)[0]).toContain('tire o trabalho lento do caminho da requisição')
    const withQueue = arch([
      ['client', 'server'],
      ['server', 'queue'],
      ['queue', 'worker'],
      ['worker', 'db'],
    ])
    expect(hints(slow, ticks, withQueue, level)[0]).toContain('Componentes perto do limite')
  })

  it('hints at a piece that is out of the air', () => {
    const out: Level = { ...calm, failures: [{ kind: 'server', index: 0, from: 2, to: 8 }] }
    const r = run(
      arch([
        ['client', 'server'],
        ['server', 'db'],
      ]),
      out,
    )
    expect(r.tips.join(' ')).toContain('fora do ar')
  })

  it('hints at latency when nothing was lost but p99 missed', () => {
    const a = lbServers(3, ['db'])
    const { ticks, summary } = runLevel(a, calm)
    const slow = { ...summary, passed: { ...summary.passed, p99: false } }
    expect(hints(slow, ticks, a, calm)).toEqual([
      'Nenhuma requisição se perdeu, mas está lento. Componentes perto do limite formam fila; folga de capacidade derruba o p99.',
    ])
  })

  it('hints at cost', () => {
    const a = lbServers(3, ['db'])
    const { ticks, summary } = runLevel(a, calm)
    const dear = { ...summary, passed: { ...summary.passed, cost: false } }
    expect(hints(dear, ticks, a, calm)).toEqual(['Acima do orçamento. Procure o componente que resolve o gargalo gastando menos.'])
  })
})

describe('lostByReason', () => {
  const none = { overload: 0, down: 0, noRoute: 0, limited: 0, breaker: 0, flaky: 0 }
  it('lists each reason that lost at least half a request', () => {
    expect(lostByReason({ ...none, overload: 1200, noRoute: 30, flaky: 0.4 })).toBe('1.200 por sobrecarga, 30 por falta de rota')
    expect(lostByReason({ ...none, down: 5 }, '/s')).toBe('5/s por queda de peça')
  })
  it('is undefined when nothing was lost', () => {
    expect(lostByReason(none)).toBeUndefined()
  })

  it('never builds a broken phrase for any reason', () => {
    const all = { overload: 1, down: 1, noRoute: 1, limited: 1, breaker: 1, flaky: 1 }
    for (const part of lostByReason(all)!.split(', ')) expect(part).toMatch(/^1 por (?!sem |fora )\S/)
  })
})
