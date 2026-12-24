// The post-mortem shown after a run: notable moments and the main bottleneck,
// derived from the ticks the engine produced.

import { count, ms, pct } from '../format'
import { isDown } from './engine'
import type { FailureReason, RunSummary, TickResult } from './engine'
import { MAX_RECEIVES, SPECS, instanceCapacity, levelWork } from './model'
import type { Architecture, Kind, Level } from './model'

export interface DebriefEvent {
  /** Second the event happened. */
  t: number
  text: string
  tone: 'info' | 'warn' | 'bad'
}

export interface Bottleneck {
  kind: Kind
  /**
   * drops: refused load above capacity. down: was offline with nothing to take over. flaky: failed
   * calls at random, whatever the load (a partner's blips, a version with a bug).
   * limited: lost nothing, but turned users away with 429s. busiest: nothing lost, but the
   * closest to its limit (the same measure as the console's "most loaded").
   */
  reason: 'drops' | 'down' | 'flaky' | 'limited' | 'busiest'
  /** Requests lost or refused there over the run, retries included (0 for busiest). */
  lost: number
  /** busiest: the piece's highest utilization in the run. */
  peak?: number
}

const HOT_UTILIZATION = 0.9
const DROPPING = 0.001

const PLURAL: Partial<Record<Kind, string>> = {
  server: 'servidores',
  db: 'bancos de dados',
  cache: 'caches',
  lb: 'load balancers',
  cdn: 'CDNs',
  limiter: 'rate limiters',
  gateway: 'API gateways',
}

/** "servidor 2" when there are several of a kind, "banco de dados" when there is one. */
export function nodeName(arch: Architecture, id: string): string {
  const node = arch.nodes.find((n) => n.id === id)!
  const raw = SPECS[node.kind].label
  // Keep acronyms ("API de pagamento", "CDN") as written; lowercase the rest.
  const label = /^[A-Z]{2}/.test(raw) ? raw : raw.toLowerCase()
  const sameKind = arch.nodes.filter((n) => n.kind === node.kind)
  return sameKind.length > 1 ? `${label} ${sameKind.indexOf(node) + 1}` : label
}

/** Names a group of nodes of one kind that did the same thing in the same second. */
function groupName(arch: Architecture, ids: string[]): string {
  if (ids.length === 1) return nodeName(arch, ids[0])
  const kind = arch.nodes.find((n) => n.id === ids[0])!.kind
  return `${ids.length} ${PLURAL[kind] ?? `peças do tipo ${SPECS[kind].label}`}`
}

/** First second at which `test` holds for each node (nodes it never holds for are left out). */
function firstSeconds(ticks: TickResult[], test: (tick: TickResult, id: string) => boolean): Map<string, number> {
  const first = new Map<string, number>()
  for (const tick of ticks) {
    for (const id of Object.keys(tick.nodes)) if (!first.has(id) && test(tick, id)) first.set(id, tick.t)
  }
  return first
}

/** Turns per-node first seconds into one event per (second, kind). */
function grouped(arch: Architecture, first: Map<string, number>, text: (who: string, plural: boolean) => string, tone: DebriefEvent['tone']): DebriefEvent[] {
  const groups = new Map<string, { t: number; ids: string[] }>()
  for (const [id, t] of first) {
    const kind = arch.nodes.find((n) => n.id === id)!.kind
    const key = `${t}:${kind}`
    const group = groups.get(key) ?? { t, ids: [] }
    group.ids.push(id)
    groups.set(key, group)
  }
  return [...groups.values()].map(({ t, ids }) => ({ t, text: text(groupName(arch, ids), ids.length > 1), tone }))
}

export function timeline(arch: Architecture, ticks: TickResult[]): DebriefEvent[] {
  const events: DebriefEvent[] = []

  // Traffic changes.
  for (let i = 1; i < ticks.length; i++) {
    const before = ticks[i - 1].rps
    const now = ticks[i].rps
    if (now === before) continue
    const ratio = now > before ? now / before : before / now
    const times = ratio >= 2 && Number.isInteger(ratio) ? ` (${ratio}×)` : ''
    events.push({
      t: ticks[i].t,
      text: `O tráfego ${now > before ? 'subiu' : 'caiu'} de ${count(before)} para ${count(now)} req/s${times}.`,
      tone: 'info',
    })
  }

  // Pieces going offline and coming back.
  for (const node of arch.nodes) {
    for (let i = 0; i < ticks.length; i++) {
      const down = ticks[i].nodes[node.id]?.down ?? false
      const wasDown = i > 0 && (ticks[i - 1].nodes[node.id]?.down ?? false)
      if (down && !wasDown) events.push({ t: ticks[i].t, text: `${capitalize(nodeName(arch, node.id))} caiu.`, tone: 'bad' })
      if (!down && wasDown) events.push({ t: ticks[i].t, text: `${capitalize(nodeName(arch, node.id))} voltou.`, tone: 'info' })
    }
  }

  // Caches whose keys expired together, and queues where poison messages keep coming back.
  for (const node of arch.nodes) {
    const hit = (i: number) => ticks[i].nodes[node.id]?.hitRate
    const drop = ticks.findIndex((_, i) => i > 0 && (hit(i) ?? 1) < 0.5 * (hit(i - 1) ?? 0))
    if (drop > 0)
      events.push({
        t: ticks[drop].t,
        text: `As chaves do ${nodeName(arch, node.id)} venceram juntas: o acerto caiu para ${Math.round((hit(drop) ?? 0) * 100)}% e as leituras foram ao banco.`,
        tone: 'bad',
      })
    const dead = ticks.find((tick) => (tick.nodes[node.id]?.deadLetters ?? 0) >= 1)
    const poison = ticks.find((tick) => (tick.nodes[node.id]?.poison ?? 0) >= 1)
    if (dead)
      events.push({
        t: dead.t,
        text: `${capitalize(nodeName(arch, node.id))} mandou a primeira mensagem envenenada para a fila morta, depois de ${MAX_RECEIVES} tentativas.`,
        tone: 'info',
      })
    else if (poison)
      events.push({
        t: poison.t,
        text: `Uma mensagem envenenada falhou e voltou para a frente da ${nodeName(arch, node.id)}: sem limite de tentativas, ela volta para sempre.`,
        tone: 'warn',
      })
  }

  const noRoute = ticks.find((tick) => tick.failed.noRoute > 0)
  if (noRoute) {
    events.push({
      t: noRoute.t,
      text: `${count(noRoute.failed.noRoute)} req/s não tinham para onde ir: falta uma ligação no desenho.`,
      tone: 'bad',
    })
  }

  const limited = ticks.find((tick) => tick.failed.limited >= 1)
  if (limited) {
    events.push({
      t: limited.t,
      text: `O rate limiter começou a recusar ${count(limited.failed.limited)} req/s de usuários com 429.`,
      tone: 'warn',
    })
  }

  // Circuit breakers opening and closing, grouped by second.
  const opened = new Map<number, number>()
  const closed = new Map<number, number>()
  for (let i = 1; i < ticks.length; i++) {
    const before = ticks[i - 1].breakers
    const now = ticks[i].breakers
    for (const key of Object.keys(now)) if (now[key] === 'open' && !before[key]) opened.set(ticks[i].t, (opened.get(ticks[i].t) ?? 0) + 1)
    for (const key of Object.keys(before)) if (!now[key]) closed.set(ticks[i].t, (closed.get(ticks[i].t) ?? 0) + 1)
  }
  for (const [t, n] of opened) {
    events.push({
      t,
      text: n === 1 ? 'Um circuit breaker abriu: as chamadas falham na hora.' : `${n} circuit breakers abriram: as chamadas falham na hora.`,
      tone: 'warn',
    })
  }
  for (const [t, n] of closed) {
    events.push({ t, text: n === 1 ? 'Um circuit breaker fechou de novo.' : `${n} circuit breakers fecharam de novo.`, tone: 'info' })
  }

  // First time each piece refused load, and first time it ran hot without refusing yet.
  const dropping = firstSeconds(ticks, (tick, id) => !tick.nodes[id].down && tick.nodes[id].dropRate > DROPPING)
  events.push(
    ...grouped(
      arch,
      dropping,
      (who, plural) => `${capitalize(who)} ${plural ? 'passaram' : 'passou'} do limite e ${plural ? 'começaram' : 'começou'} a descartar requisições.`,
      'bad',
    ),
  )
  const hot = firstSeconds(ticks, (tick, id) => tick.nodes[id].utilization > HOT_UTILIZATION && (dropping.get(id) ?? Infinity) > tick.t)
  events.push(
    ...grouped(arch, hot, (who, plural) => `${capitalize(who)} ${plural ? 'passaram' : 'passou'} de 90% de utilização; a fila começa a crescer.`, 'warn'),
  )

  // Events were pushed causes first (traffic, outages, missing links, then load);
  // a stable sort by second keeps that order within each second.
  return events.sort((a, b) => a.t - b.t)
}

/**
 * The kind of piece that hurt the run most: where requests were lost, or else, when nothing was
 * lost at all, the piece closest to its limit. Undefined when requests were lost outside any piece
 * (a missing link, an open breaker): no piece is to blame, and the hints name the cause.
 */
export function bottleneck(arch: Architecture, ticks: TickResult[]): Bottleneck | undefined {
  const lost = new Map<Kind, { drops: number; down: number; flaky: number }>()
  let busiest: { kind: Kind; utilization: number } | undefined
  for (const tick of ticks) {
    for (const [id, stats] of Object.entries(tick.nodes)) {
      const kind = arch.nodes.find((n) => n.id === id)!.kind
      const entry = lost.get(kind) ?? { drops: 0, down: 0, flaky: 0 }
      entry[stats.down ? 'down' : 'drops'] += stats.lost - (stats.blips ?? 0)
      entry.flaky += stats.blips ?? 0
      lost.set(kind, entry)
      if (!stats.down && stats.utilization > (busiest?.utilization ?? 0)) busiest = { kind, utilization: stats.utilization }
    }
  }
  let worst: Bottleneck | undefined
  for (const [kind, { drops, down, flaky }] of lost) {
    const reason = flaky > Math.max(drops, down) ? 'flaky' : down > drops ? 'down' : 'drops'
    const amount = Math.max(drops, down, flaky)
    if (amount >= 1 && amount > (worst?.lost ?? 0)) worst = { kind, reason, lost: amount }
  }
  if (worst) return worst
  // Nothing failed, but users were turned away: the piece that refused them is where the run hurt.
  const refusedUsers = ticks.reduce((sum, tick) => sum + tick.failed.limited, 0)
  if (refusedUsers >= 1) {
    const refusedBy = new Map<Kind, number>()
    for (const tick of ticks) {
      for (const [id, stats] of Object.entries(tick.nodes)) {
        const kind = arch.nodes.find((n) => n.id === id)!.kind
        refusedBy.set(kind, (refusedBy.get(kind) ?? 0) + (stats.refused ?? 0))
      }
    }
    const kind = [...refusedBy].sort((a, b) => b[1] - a[1])[0][0]
    return { kind, reason: 'limited', lost: refusedUsers }
  }
  const failed = ticks.reduce((sum, tick) => sum + Object.values(tick.failed).reduce((a, b) => a + b, 0), 0)
  if (failed >= 1) return undefined
  return busiest && { kind: busiest.kind, reason: 'busiest', lost: 0, peak: busiest.utilization }
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

const BOTTLENECK_TEXT: Record<Bottleneck['reason'], (neck: Bottleneck) => string> = {
  drops: ({ lost }) => `Descartou ${count(lost)} requisições por excesso de carga.`,
  down: ({ lost }) => `Ficou fora do ar sem outra peça para assumir, e ${count(lost)} requisições se perderam.`,
  flaky: ({ lost }) => `Falhou ${count(lost)} requisições ao acaso, sem relação com a carga: um defeito, não falta de capacidade.`,
  limited: ({ lost }) => `Recusou ${count(lost)} requisições de usuários com 429: o que está atrás dele não aguentava mais.`,
  busiest: ({ peak = 0 }) =>
    `Nada se perdeu. Foi a peça mais perto do limite, com ${Math.round(peak * 100)}% de utilização no pico: se o tráfego subir, é ela que começa a descartar.`,
}

const REASONS: [FailureReason, string][] = [
  ['overload', 'sobrecarga'],
  ['down', 'queda de peça'],
  ['noRoute', 'falta de rota'],
  ['limited', 'limite (429)'],
  ['breaker', 'circuit breaker aberto'],
  ['flaky', 'falha transitória'],
]

/** "120 por sobrecarga, 30 sem rota", or undefined when nothing was lost. */
export function lostByReason(failed: Record<FailureReason, number>, unit = ''): string | undefined {
  const parts = REASONS.filter(([r]) => failed[r] >= 0.5).map(([r, name]) => `${count(failed[r])}${unit} por ${name}`)
  return parts.length ? parts.join(', ') : undefined
}

/** Share of capacity the briefings teach to leave free, so a piece counts as 70% of what it takes. */
export const HEADROOM = 0.3

/** A sibling under this utilization has room to spare while another of its kind drops load. */
const IDLE_BELOW = 0.9

/**
 * One line per kind of piece that dropped load, with the run's numbers and the next action but not
 * the finished design: each kind sums its saturated instances at the second they were furthest over.
 */
function saturationHints(arch: Architecture, ticks: TickResult[], level: Level): string[] {
  const lines: string[] = []
  for (const kind of new Set(arch.nodes.map((n) => n.kind))) {
    let worst: { ids: string[]; load: number; cap: number; idle: boolean } | undefined
    for (const tick of ticks) {
      const hit = arch.nodes.filter((n) => n.kind === kind && !tick.nodes[n.id]?.down && tick.nodes[n.id]?.dropRate > DROPPING)
      const load = hit.reduce((sum, n) => sum + tick.nodes[n.id].load, 0)
      const cap = hit.reduce((sum, n) => sum + instanceCapacity(level, n), 0)
      // Siblings of the same kind with room to spare: the load is badly shared, not short.
      const idle = arch.nodes.some((n) => n.kind === kind && !hit.includes(n) && !tick.nodes[n.id]?.down && tick.nodes[n.id]?.utilization < IDLE_BELOW)
      if (hit.length && load - cap > (worst ? worst.load - worst.cap : 0)) worst = { ids: hit.map((n) => n.id), load, cap, idle }
    }
    if (!worst) continue
    const many = worst.ids.length > 1
    const who = capitalize(groupName(arch, worst.ids))
    // Load is weighted by work: where a request costs more than a plain one, it is not req/s.
    const heavy = levelWork(level, arch).some((w) => w.factor !== 1 && w.kinds.includes(kind))
    const base = heavy
      ? `${who} ${many ? 'recebem' : 'recebe'} mais trabalho do que ${many ? 'aguentam' : 'aguenta'}, porque cada requisição pesa mais aqui`
      : `${who} ${many ? 'recebem' : 'recebe'} ${count(worst.load)} req/s e ${many ? 'aguentam' : 'aguenta'} ${count(worst.cap)}`
    const repeatedReads = level.mix.read >= 0.5 && !arch.nodes.some((n) => n.kind === 'cache')
    if (worst.idle && arch.nodes.some((n) => SPECS[n.kind].balances))
      lines.push(
        `${base}, mas outras peças do mesmo tipo têm folga: a carga está desigual. Antes de comprar mais, olhe como o balanceador reparte (estratégia e pesos).`,
      )
    else if (kind === 'db' && repeatedReads) lines.push(`${base}: ponha uma peça que guarde respostas na frente dele, porque as mesmas leituras se repetem.`)
    else if (kind === 'server' && !heavy)
      lines.push(
        `${base}: faltam ${count(worst.load - worst.cap)} req/s. Conte cada servidor como ${count(SPECS.server.capacity * (1 - HEADROOM))} req/s, com ${Math.round(HEADROOM * 100)}% de folga, para ver quantos precisa.`,
      )
    else {
      // A single or external piece cannot be split; the rest of the sentence is gender-free.
      const splittable = !SPECS[kind].external && SPECS[kind].maxCount !== 1
      lines.push(`${base}: reduza o que chega${splittable ? ' ou divida a carga com mais peças' : ''}.`)
    }
  }
  return lines
}

export function hints(summary: RunSummary, ticks: TickResult[], arch: Architecture, level: Level): string[] {
  const total = ticks.reduce((s, t) => s + t.rps, 0) || 1
  const out: string[] = []
  if (summary.failed.noRoute / total > 0.001)
    out.push('Algumas requisições não tinham para onde ir. Confira se os usuários chegam a um servidor e se cada servidor chega ao banco.')
  if (summary.failed.overload / total > 0.001) out.push(...saturationHints(arch, ticks, level))
  const stormy = arch.edges.some((e) => (e.retries ?? 0) > 0 && !e.backoff && !e.breaker)
  // A fragile piece down when the level did not take it out: load knocked it over.
  const crashedNode = arch.nodes.find(
    (node) => SPECS[node.kind].crashesAbove !== undefined && ticks.some((t) => t.nodes[node.id]?.down && !isDown(arch, level, node, t.t)),
  )
  const crashed = crashedNode !== undefined
  if (crashedNode) {
    const name = SPECS[crashedNode.kind].label
    out.push(
      stormy
        ? `Tentativas extras sem backoff chegam todas no mesmo segundo e multiplicam a carga de quem já está mal: ${name} recebeu a enxurrada e caiu. Ligue o backoff ou um circuit breaker na ligação.`
        : `${name} recebeu bem mais do que aguenta e caiu por alguns segundos. Reduza o que chega até ele.`,
    )
  }
  if (summary.failed.breaker / total > 0.001)
    out.push(
      `${pct(summary.failed.breaker / total)} das requisições falharam na hora num circuit breaker aberto. É o preço de deixar o destino se recuperar; o que não pode é ele cair de novo assim que fecha.`,
    )
  // A piece of the drawing running a version with a bug, rather than a partner's flaky API.
  const buggy = level.nodeTweaks?.some((tw) => tw.flaky && arch.nodes.some((n) => n.id === tw.id))
  if (summary.failed.flaky / total > 0.001)
    out.push(
      buggy
        ? `${pct(summary.failed.flaky / total)} das requisições falharam no servidor com a versão nova: o bug derruba parte do que ele atende, sem relação com a carga. Mande menos tráfego para ele pelo peso no balanceador, ou tire-o da roda.`
        : `${pct(summary.failed.flaky / total)} das requisições falharam à toa: uma peça de outra empresa erra de vez em quando, sem relação com a carga. Uma tentativa extra resolve a maioria; numa escrita, ligue também a chave de idempotência.`,
    )
  const avalanche = arch.nodes.some((n) => {
    const hits = ticks.map((t) => t.nodes[n.id]?.hitRate).filter((h) => h !== undefined)
    return hits.length > 0 && Math.min(...hits) < 0.5 * Math.max(...hits)
  })
  if (avalanche)
    out.push(
      'As chaves do cache venceram todas no mesmo segundo e o acerto despencou: cada leitura foi ao banco de uma vez. Trocar o TTL só muda quando isso acontece; um jitter no TTL espalha as chaves no tempo.',
    )
  if (summary.failed.limited / total > 0.001)
    out.push(
      `${pct(summary.failed.limited / total)} das requisições de usuários foram recusadas com 429. Recusar rápido protege o que está atrás, mas cada 429 é alguém sem resposta: dê mais capacidade ao que fica depois do limite.`,
    )
  // A crash from overload is already explained above; this one is about pieces taken out by the level.
  if (summary.failed.down / total > 0.001 && !crashed)
    out.push('Requisições foram mandadas para um servidor fora do ar. Um load balancer para de enviar tráfego a servidores que caem.')
  if (!summary.passed.p99 && out.length === 0)
    out.push(
      ticks.some((t) => Object.values(t.nodes).some((n) => n.down))
        ? 'Nenhuma requisição se perdeu, mas está lento: com uma peça fora do ar, as que sobraram ficam com a carga dela e formam fila. Folga de capacidade derruba o p99.'
        : (slowWrites(arch, level, summary.p99Ms) ??
            'Nenhuma requisição se perdeu, mas está lento. Componentes perto do limite formam fila; folga de capacidade derruba o p99.'),
    )
  if (summary.staleReadRate >= 0.01)
    out.push(
      `${pct(summary.staleReadRate)} das leituras devolveram dado velho. Réplicas e índices de busca atrasam mais quando recebem muitas mudanças ou estão cheios de leituras; uma réplica sem ligação do banco, ou um índice que não assina um tópico, nunca é atualizado.`,
    )
  if (!summary.passed.duplicates)
    out.push(
      level.poison?.afterWrite && arch.nodes.some((n) => n.kind === 'queue')
        ? `${pct(summary.duplicateRate)} das escritas rodaram duas vezes: a fila entregou de novo mensagens que o worker já tinha gravado antes de travar. Ligue a chave de idempotência entre a fila e o worker, ou entre o worker e o banco, para a repetição ser reconhecida.`
        : `${pct(summary.duplicateRate)} das escritas foram executadas duas vezes: a resposta se perdeu e a tentativa extra repetiu o pedido. Ligue a chave de idempotência na ligação, para o destino reconhecer a repetição.`,
    )
  const last = ticks.at(-1)
  const poisoned = last ? Object.values(last.nodes).reduce((sum, n) => sum + (n.poison ?? 0), 0) : 0
  const parked = last ? Object.values(last.nodes).reduce((sum, n) => sum + (n.deadLetters ?? 0), 0) : 0
  if (poisoned >= 1 && parked < 1)
    out.push(
      `${count(poisoned)} mensagens envenenadas terminaram a rodada voltando para a fila: cada uma falha sempre e prende os workers. Ligue a fila morta na fila, para a mensagem sair do caminho depois de ${MAX_RECEIVES} tentativas.`,
    )
  if (parked >= 1)
    out.push(
      `${count(parked)} mensagens foram para a fila morta. Saíram do caminho, mas ninguém as processou: fora do jogo, alguém corrige o defeito e as reprocessa.`,
    )
  // Poison coming back forever explains the backlog better than too few workers; poison still
  // on its way to the dead-letter queue is no backlog.
  const plainBacklog = summary.backlogAtEnd - poisoned
  if (plainBacklog >= 1 && !(poisoned >= 1 && parked < 1))
    out.push(
      `A rodada terminou com ${count(plainBacklog)} mensagens esperando na fila. Se o backlog não esvazia, o problema só foi adiado: ponha mais workers.`,
    )
  if (summary.async.lost >= 1)
    out.push(
      `${count(summary.async.lost)} escritas foram aceitas pela fila e se perderam depois. Confira se os workers chegam ao banco e se ele aguenta o ritmo deles.`,
    )
  if (!summary.passed.cost) out.push('Acima do orçamento. Procure o componente que resolve o gargalo gastando menos.')
  return out
}

/** Slow with many writes and no queue: the request waits for work it could hand off. */
function slowWrites(arch: Architecture, level: Level, p99Ms: number): string | undefined {
  if (level.mix.write < 0.3 || arch.nodes.some((n) => n.kind === 'queue')) return undefined
  return `Nenhuma requisição se perdeu, mas o p99 foi de ${ms(p99Ms)} para uma meta de ${ms(level.goals.maxP99Ms)}. Boa parte dos pedidos é escrita e cada um espera o banco gravar antes de responder: tire o trabalho lento do caminho da requisição, deixando-o para depois numa fila com workers.`
}

/** Everything the result screen says about a run, in one call. */
export function debrief(arch: Architecture, ticks: TickResult[], summary: RunSummary, level: Level) {
  const neck = bottleneck(arch, ticks)
  return {
    events: timeline(arch, ticks),
    neck,
    neckText: neck ? BOTTLENECK_TEXT[neck.reason](neck) : '',
    tips: hints(summary, ticks, arch, level),
  }
}
