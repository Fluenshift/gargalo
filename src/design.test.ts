import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { stages } from './career'
import { dailyLevel, isIncidentDay } from './daily'
import { createSystem, levelOf } from './freeMode'
import { INCIDENTS } from './incidents'
import type { Design } from './design'
import { designKey, freshDesign, loadDesign, toArchitecture } from './design'
import { careerPlay, dailyPlay, freePlay, incidentPlay } from './play'
import type { Play } from './play'
import type { Architecture } from './sim/model'

const store = new Map<string, string>()
beforeEach(() => {
  store.clear()
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) })
})
afterEach(() => vi.unstubAllGlobals())

/** What the player draws on top of a play's start: a balancer, a server, a DNS, a cache and a queue with every setting, linked with every policy. */
const drawn = (start: Architecture): Architecture => ({
  nodes: [
    ...start.nodes,
    { id: 'lb-x', kind: 'lb', balance: 'hash' },
    { id: 'server-x', kind: 'server', region: 'eu', weight: 5 },
    { id: 'dns-x', kind: 'dns', ttl: 5 },
    { id: 'cache-x', kind: 'cache', cacheTtl: 20, jitter: true },
    { id: 'queue-x', kind: 'queue', dlq: true },
  ],
  edges: [...start.edges, { source: 'lb-x', target: 'server-x', retries: 2, backoff: true, breaker: true, idempotent: true, protocol: 'grpc' }],
})

const archOf = ({ nodes, edges }: Design) => toArchitecture(nodes, edges)

/** Draw, save the way the board does, reload, and read the architecture back. */
function roundTrip(play: Play, arch: Architecture): Architecture {
  const { nodes, edges } = freshDesign(arch)
  const json = JSON.stringify({ nodes, edges })
  if (play.free) {
    const free = createSystem([], { design: JSON.parse(json) }).system
    return archOf(loadDesign(freePlay(free, play.level)))
  }
  localStorage.setItem(designKey(play.level), json)
  return archOf(loadDesign(play))
}

const sorted = (a: Architecture): Architecture => ({
  nodes: [...a.nodes].sort((x, y) => x.id.localeCompare(y.id)),
  edges: [...a.edges].sort((x, y) => `${x.source}${x.target}`.localeCompare(`${y.source}${y.target}`)),
})

describe('design round trip', () => {
  const stage = stages()[1]
  const dayOf = (incident: boolean) => ['2026-11-16', '2026-11-17'].find((d) => isIncidentDay(d) === incident)!
  const system = createSystem([], {}).system
  const plays: [string, Play][] = [
    ['career', careerPlay(stage)],
    ['daily', dailyPlay(dailyLevel(dayOf(false)))],
    ['daily incident', dailyPlay(dailyLevel(dayOf(true)))],
    ['incident', incidentPlay(INCIDENTS[0])],
    ['free mode', freePlay(system, levelOf(system))],
  ]

  it('says every piece is open only in the daily challenge and free mode', () => {
    expect(plays.filter(([, play]) => play.allOpen).map(([name]) => name)).toEqual(['daily', 'daily incident', 'free mode'])
  })

  it.each(plays)('gives back the architecture drawn in %s', (_, play) => {
    const arch = drawn(play.start)
    expect(sorted(roundTrip(play, arch))).toEqual(sorted(arch))
  })

  it('opens the start when nothing is saved, and the shared design over it', () => {
    const play = careerPlay(stage)
    expect(sorted(archOf(loadDesign(play)))).toEqual(sorted(play.start))
    const shared = freshDesign(drawn(play.start))
    expect(loadDesign({ ...play, shared })).toBe(shared)
  })

  it('starts over when the saved design cannot be drawn', () => {
    const play = careerPlay(stage)
    localStorage.setItem(designKey(play.level), '{"nodes":"nope"}')
    expect(loadDesign(play).nodes.map((n) => n.id)).toEqual(freshDesign(play.start).nodes.map((n) => n.id))
  })

  it('keeps the users on the board undeletable', () => {
    expect(freshDesign(careerPlay(stage).start).nodes.find((n) => n.id === 'client')?.deletable).toBe(false)
  })
})

describe('career opening', () => {
  it('marks the first phase and every later one, and the later ones start with the users only', () => {
    const all = stages()
    expect(careerPlay(all[0]).opening).toBe('first')
    expect(careerPlay(all[1]).opening).toBe('empty')
    expect(careerPlay(all[1]).start.nodes.map((n) => n.kind)).toEqual(['client'])
  })

  it('says a phase starts empty only when it does', () => {
    for (const stage of stages().slice(1)) {
      const play = careerPlay(stage)
      expect(play.opening === 'empty', stage.level.id).toBe(play.start.nodes.length === 1)
    }
  })
})
