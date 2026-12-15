// Incident mode (#227): a system that used to work arrives broken, with an alert and no cause.
// The player reads the symptoms, more of them with each hint, names the culprit piece and the
// cause, and only then fixes the drawing. Each incident is a level built from what the engine
// already simulates (a piece down, a hot key, a region gone dark); `Level.incident` hides it.

import type { TickResult } from './sim/engine'
import type { Architecture, Incident, Level } from './sim/model'

/** Hints an incident offers, in order: utilization per piece, the log, where to look. */
export const HINTS = 3

/** The symptom shown for free (#267): only the pieces that are down or saturated in the tick, with no flows. */
export const symptomTick = (tick: TickResult): TickResult => ({
  ...tick,
  nodes: Object.fromEntries(Object.entries(tick.nodes).filter(([, s]) => s.down || s.dropRate > 0.001 || s.utilization > 0.9)),
  edges: {},
  breakers: {},
})

/** A level that is an incident. */
export type IncidentLevel = Level & { incident: Incident }

/** Ids `prefix-1`…`prefix-n`. */
const ids = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}-${i + 1}`)

/** The legacy front (users, CDN, load balancer) with `servers` servers that each link to `to`. */
function front(servers: string[], to: string[]): Architecture {
  return {
    nodes: [{ id: 'client', kind: 'client' }, { id: 'cdn', kind: 'cdn' }, { id: 'lb', kind: 'lb' }, ...servers.map((id) => ({ id, kind: 'server' as const }))],
    edges: [
      { source: 'client', target: 'cdn' },
      { source: 'cdn', target: 'lb' },
      ...servers.flatMap((s) => [{ source: 'lb', target: s }, ...to.map((t) => ({ source: s, target: t }))]),
    ],
  }
}

const REPLICA_SERVERS = ids('server', 4)
const SHARD_SERVERS = ids('server', 5)
const SHARDS = ids('shard', 3)

export const INCIDENTS: IncidentLevel[] = [
  {
    id: 'incidente-catalogo-lento',
    title: 'Catálogo lento',
    briefing:
      'O catálogo funcionava e ficou lento sem ninguém mexer em nada. São 1.600 req/s, 70% leituras; o cache acerta 30% delas, e o resto vai a duas réplicas de leitura, 1.000 req/s cada. O banco primário fica com as escritas.',
    durationS: 60,
    mix: { static: 0.2, read: 0.7, write: 0.1 },
    traffic: [{ from: 0, rps: 1600 }],
    tweaks: { cache: { serves: { read: 0.3, bot: 0.3 } } },
    failures: [{ kind: 'replica', index: 0, id: 'replica-1', from: 10, to: 60 }],
    goals: { minAvailability: 0.99, maxP99Ms: 500, maxCost: 650 },
    start: {
      nodes: [
        ...front(REPLICA_SERVERS, ['cache']).nodes,
        { id: 'cache', kind: 'cache' },
        { id: 'db', kind: 'db' },
        { id: 'replica-1', kind: 'replica' },
        { id: 'replica-2', kind: 'replica' },
      ],
      edges: [
        ...front(REPLICA_SERVERS, ['cache']).edges,
        { source: 'cache', target: 'db' },
        ...['replica-1', 'replica-2'].flatMap((r) => [
          { source: 'cache', target: r },
          { source: 'db', target: r },
        ]),
      ],
    },
    incident: {
      alert: 'Alerta: o p99 do catálogo passou de 500 ms aos 10s e não voltou.',
      culprits: ['replica-1'],
      causes: [
        { id: 'pico', label: 'Um pico de tráfego' },
        { id: 'cache-frio', label: 'O cache esvaziou e esfriou' },
        { id: 'replica-fora', label: 'Uma réplica saiu do ar' },
        { id: 'banco-lento', label: 'O banco primário ficou lento' },
      ],
      cause: 'replica-fora',
      explanation:
        'A réplica 1 caiu aos 10s. O health check tirou ela da roda, e a réplica 2 passou a receber todas as leituras que erram o cache: perto do limite, a fila cresce e o p99 sobe. Outra réplica no lugar da que caiu devolve a folga, ligada como as outras: o Cache manda as leituras para ela, e o Banco copia os dados para ela.',
      area: 'O problema está nas cópias do banco, que respondem as leituras que o cache não acerta.',
      seed: 7,
    },
  },
  {
    id: 'incidente-produto-viral',
    title: 'Pedidos falhando',
    briefing:
      'Uma loja grande, com o banco dividido em três partições pela chave do produto, 1.000 req/s cada. São 2.400 req/s, 60% leituras e 10% pedidos, e nada mudou no desenho. Os servidores leem e gravam direto nas partições.',
    durationS: 60,
    mix: { static: 0.3, read: 0.6, write: 0.1 },
    traffic: [{ from: 0, rps: 2400 }],
    hotKey: 0.6,
    failures: [],
    goals: { minAvailability: 0.99, maxP99Ms: 600, maxCost: 750 },
    start: {
      nodes: [...front(SHARD_SERVERS, SHARDS).nodes, ...SHARDS.map((id) => ({ id, kind: 'shard' as const }))],
      edges: front(SHARD_SERVERS, SHARDS).edges,
    },
    incident: {
      alert: 'Alerta: desde que um influenciador postou o link de um produto, parte dos pedidos e das páginas falha.',
      culprits: ['shard-1'],
      causes: [
        { id: 'servidores', label: 'Servidores sem folga' },
        { id: 'particao-fora', label: 'Uma partição saiu do ar' },
        { id: 'chave-quente', label: 'Uma chave quente lota uma partição' },
        { id: 'bot', label: 'Um bot raspando o site' },
      ],
      cause: 'chave-quente',
      explanation:
        'Mais da metade das leituras e dos pedidos é do mesmo produto, e a chave dele cai sempre na partição 1: ela recebe mais do que aguenta enquanto as outras sobram. Partição a mais não esfria a chave quente; um cache na frente responde as leituras dela.',
      area: 'O problema está numa das partições do banco.',
      seed: 7,
    },
  },
  {
    id: 'incidente-metade-fora',
    title: 'Metade fora do ar',
    briefing:
      'A fintech roda em São Paulo e em Virgínia, com um DNS geográfico na frente e o banco primário em São Paulo. Metade dos clientes está em cada país. São 1.200 req/s, e o DNS guarda as respostas por 300 s.',
    durationS: 60,
    mix: { static: 0.3, read: 0.6, write: 0.1 },
    traffic: [{ from: 0, rps: 1200 }],
    users: { sa: 0.5, us: 0.5 },
    regionOutages: [{ region: 'us', from: 15, to: 60 }],
    failures: [],
    endpoints: { static: 'GET /faturas/:id.pdf', read: 'GET /contas/:id/saldo', write: 'POST /transferencias' },
    goals: { minAvailability: 0.95, maxP99Ms: 500, maxCost: 700 },
    start: {
      nodes: [
        { id: 'client', kind: 'client' },
        { id: 'dns', kind: 'dns', ttl: 300 },
        { id: 'cdn', kind: 'cdn' },
        { id: 'lb', kind: 'lb' },
        ...ids('server', 2).map((id) => ({ id, kind: 'server' as const })),
        { id: 'cache', kind: 'cache' },
        { id: 'db', kind: 'db' },
        { id: 'cdn-us', kind: 'cdn', region: 'us' },
        { id: 'lb-us', kind: 'lb', region: 'us' },
        ...ids('server-us', 3).map((id) => ({ id, kind: 'server' as const, region: 'us' as const })),
        { id: 'cache-us', kind: 'cache', region: 'us' },
      ],
      edges: [
        { source: 'client', target: 'dns' },
        { source: 'dns', target: 'cdn' },
        { source: 'dns', target: 'cdn-us' },
        { source: 'cdn', target: 'lb' },
        { source: 'cdn-us', target: 'lb-us' },
        ...ids('server', 2).flatMap((s) => [
          { source: 'lb', target: s },
          { source: s, target: 'cache' },
        ]),
        ...ids('server-us', 3).flatMap((s) => [
          { source: 'lb-us', target: s },
          { source: s, target: 'cache-us' },
        ]),
        { source: 'cache', target: 'db' },
        { source: 'cache-us', target: 'db' },
      ],
    },
    incident: {
      alert: 'Alerta: desde os 15s, metade das requisições falha.',
      culprits: ['cdn-us', 'lb-us', ...ids('server-us', 3), 'cache-us'],
      causes: [
        { id: 'banco-fora', label: 'O banco primário saiu do ar' },
        { id: 'regiao-fora', label: 'Uma região inteira saiu do ar' },
        { id: 'dns-fora', label: 'O DNS saiu do ar' },
        { id: 'pico', label: 'Um pico de tráfego' },
      ],
      cause: 'regiao-fora',
      explanation:
        'A região de Virgínia caiu aos 15s, com tudo o que roda nela. O DNS desvia para São Paulo, mas cada cliente guarda a resposta antiga por 300 s, o TTL, e segue indo à região morta até o fim. Com TTL curto o desvio leva segundos, e São Paulo precisa de folga para receber todo mundo.',
      area: 'O problema está em Virgínia.',
      seed: 7,
    },
  },
]

/** The incident with this id, if any. */
export const findIncident = (id: string): IncidentLevel | undefined => INCIDENTS.find((l) => l.id === id)

/** Whether `pieceId` and `causeId` name what went wrong. */
export const diagnoses = (incident: Incident, pieceId: string, causeId: string): boolean => incident.culprits.includes(pieceId) && causeId === incident.cause

/**
 * Stars for an incident: none until the fix passes the goals at the incident's seed; then three,
 * one less for each hint taken and one less when a diagnosis was wrong first, at least one.
 */
export function incidentStars(solved: boolean, { hints, missed }: Pick<IncidentState, 'hints' | 'missed'>): number {
  if (!solved) return 0
  return Math.max(1, 3 - hints - (missed ? 1 : 0))
}

/** `a` plus some pieces and links, minus the links `drop` matches. */
function patched(
  a: Architecture,
  nodes: Architecture['nodes'],
  edges: Architecture['edges'],
  drop: (e: Architecture['edges'][number]) => boolean = () => false,
): Architecture {
  return { nodes: [...a.nodes, ...nodes], edges: [...a.edges.filter((e) => !drop(e)), ...edges] }
}

const startOf = (id: string) => findIncident(id)!.start!

/**
 * A fix for each incident that meets its goals on every seed: the daily challenge offers it
 * as the day's answer, and the tests hold the incident to it.
 */
export const INCIDENT_FIXES: Record<string, Architecture> = {
  // Another replica takes the reads the dead one left.
  'incidente-catalogo-lento': patched(
    startOf('incidente-catalogo-lento'),
    [{ id: 'replica-3', kind: 'replica' }],
    [
      { source: 'cache', target: 'replica-3' },
      { source: 'db', target: 'replica-3' },
    ],
  ),
  // A cache in front of the partitions answers the hot key's reads.
  'incidente-produto-viral': patched(
    startOf('incidente-produto-viral'),
    [{ id: 'cache', kind: 'cache' }],
    [...SHARD_SERVERS.map((s) => ({ source: s, target: 'cache' })), ...SHARDS.map((t) => ({ source: 'cache', target: t }))],
    (e) => e.target.startsWith('shard'),
  ),
  // A short TTL fails the users over in seconds, and São Paulo gets room for all of them.
  'incidente-metade-fora': (() => {
    const start = startOf('incidente-metade-fora')
    const withTtl = { ...start, nodes: start.nodes.map((n) => (n.kind === 'dns' ? { ...n, ttl: 5 as const } : n)) }
    return patched(
      withTtl,
      [{ id: 'server-3', kind: 'server' }],
      [
        { source: 'lb', target: 'server-3' },
        { source: 'server-3', target: 'cache' },
      ],
    )
  })(),
}

/** What the player did on one incident: hints taken, a wrong diagnosis, the right one. */
export interface IncidentState {
  hints: number
  /** A diagnosis was wrong before the right one: the diagnosis star is gone. */
  missed: boolean
  diagnosed: boolean
}

export const FRESH_INCIDENT: IncidentState = { hints: 0, missed: false, diagnosed: false }

/** Where an incident's state is kept, so a reload does not give the hints back. */
export const incidentStateKey = (levelId: string) => `gargalo:incidente:${levelId}`

/** Reads a saved incident state; anything malformed starts the incident over. */
export function loadIncidentState(raw: string | null): IncidentState {
  try {
    const v: unknown = JSON.parse(raw ?? 'null')
    if (typeof v !== 'object' || v === null) return FRESH_INCIDENT
    const { hints, missed, diagnosed } = v as Record<string, unknown>
    return {
      hints: Number.isInteger(hints) && (hints as number) >= 0 && (hints as number) <= HINTS ? (hints as number) : 0,
      missed: missed === true,
      diagnosed: diagnosed === true,
    }
  } catch {
    return FRESH_INCIDENT
  }
}
