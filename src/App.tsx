import { Suspense, lazy, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, PointerEvent, ReactNode } from 'react'
import { Background, BackgroundVariant, Controls, ReactFlow, ReactFlowProvider, addEdge, useEdgesState, useNodesState, useReactFlow } from '@xyflow/react'
import type {
  Connection,
  Edge,
  FitViewOptions,
  IsValidConnection,
  OnBeforeDelete,
  OnConnectEnd,
  OnConnectStart,
  OnNodeDrag,
  OnSelectionChangeFunc,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import './App.css'
import { TopBar } from './TopBar'
import { incidentPlace, navigate, pathOf, screenOf } from './route'
import type { Screen } from './route'
import { LockIcon } from './LockIcon'
import { ContextMenu } from './ContextMenu'
import type { MenuItem } from './ContextMenu'
import { applyRemoval, eventPoint, isEmptyRemoval, planRemoval, pointInRect, pushBounded, removalMessage, undoRemoval } from './editing'
import type { Removal } from './editing'
import { EditorContext } from './editorContext'
import { dialogOpen, escapeFor, isTyping, stepIndex } from './keys'
import type { Editor } from './editorContext'
import { CodePanel } from './CodePanel'
import { serverCode } from './serverCode'
import { Inspector } from './Inspector'
import { IncidentPanel } from './IncidentPanel'
import { ALTERNATIVES } from './alternatives'
import { KindIcon } from './KindIcon'
import {
  ALL_SETTINGS,
  COMPANIES,
  CURRENT_KEY,
  PASSED_KEY,
  findStage,
  incidentUnlock,
  levelStatus,
  loadProgress,
  pieceUnlock,
  settingsAt,
  stages,
  startArchitecture,
} from './career'
import type { Passed, Progress, Stage } from './career'
import { DAILY_KEY, dailyLevel, dailyXp, loadDaily, localDate, shareText, streak } from './daily'
import type { Daily, DailyRecord } from './daily'
import { loadLearned } from './oficina/projeto/aprendido'
import { TrafficEditor } from './TrafficEditor'
import {
  FREE_KEY,
  TEMPLATES,
  createSystem,
  deleteSystem,
  duplicateSystem,
  importSystem,
  levelOf,
  loadSystems,
  renameSystem,
  startOf,
  updateDesign,
  updateTraffic,
  validateTraffic,
} from './freeMode'
import type { FreeSystem, SavedDesign } from './freeMode'
import { Stars } from './Stars'
import { GoalRow } from './GoalRow'
import { FAST_SHARE, INCIDENTE_PREFIX, RESULTS_KEY, THRIFTY_SHARE, loadResults, record, resultOf, starGaps, verdictOf, xpGain } from './score'
import { FRESH_INCIDENT, HINTS, findIncident, symptomTick, diagnoses, incidentStars, incidentStateKey, loadIncidentState } from './incidents'
import type { IncidentLevel, IncidentState } from './incidents'
import type { LevelResult, Results } from './score'
import { NodeCard } from './NodeCard'
import { RegionArea } from './RegionArea'
import type { RegionAreaNode } from './RegionArea'
import { NodeRunStats } from './NodeRunStats'
import type { ComponentNode } from './NodeCard'
import { MAX_EDGES, MAX_NODES, parseDesign } from './savedDesign'
import { drawShareCard } from './shareImage'
import { decodeShare, encodeShare } from './shareLink'
import { LinkPanel } from './LinkPanel'
import type { LinkPolicy } from './LinkPanel'
import { RemovableEdge } from './RemovableEdge'
import { Sparkline } from './Sparkline'
import { YardStrip } from './YardStrip'
import type { YardInput } from './yard'
import { isDown, runLevel } from './sim/engine'
import type { FailureReason, NodeStats, RunSummary, TickResult } from './sim/engine'
import { runInBackground } from './sim/runner'
import { bottleneck, nodeName, timeline } from './sim/debrief'
import type { Bottleneck } from './sim/debrief'
import { costPerMillion, mostSaturated } from './sim/metrics'
import { splitTerms } from './concepts'
import type { GlossaryEntry } from './concepts'
import {
  HOME_REGION,
  PROTOCOLS,
  REGIONS,
  SPECS,
  balanceOf,
  canConnect,
  canSetBalance,
  instanceCapacity,
  connectRefusal,
  endpointsOf,
  levelRegions,
  lockedLink,
  openEdges,
  regionOf,
  totalCost,
  DEFAULT_TTL,
  DEFAULT_CACHE_TTL,
  DEFAULT_WEIGHT,
  MAX_RECEIVES,
  cacheTtlScale,
  instanceTag,
  levelPieces,
  priceLabel,
} from './sim/model'
import type { ArchNode, Architecture, Incident, Kind, Level, Region, Setting } from './sim/model'

// Screens away from the board load when first opened.
const CareerMap = lazy(() => import('./CareerMap').then((m) => ({ default: m.CareerMap })))
const FreeSystems = lazy(() => import('./FreeSystems').then((m) => ({ default: m.FreeSystems })))
const Profile = lazy(() => import('./Profile').then((m) => ({ default: m.Profile })))
const Incidents = lazy(() => import('./IncidentsPage').then((m) => ({ default: m.Incidents })))

const nodeTypes = { component: NodeCard, region: RegionArea }
const DELETE_KEYS = ['Backspace', 'Delete']
/** 11.5% a side: the framing `padding: 0.3` gave before React Flow 13, which reads bare numbers as pixels. */
const FIT_VIEW: FitViewOptions = { maxZoom: 1, padding: '11.5%' }
/** On a wide screen the brief floats over the left of the canvas: the first fit leaves room for it. */
const firstFit = (): FitViewOptions =>
  typeof window !== 'undefined' && window.matchMedia('(min-width: 641px)').matches
    ? { maxZoom: 1, padding: { top: '190px', left: '440px', right: '24px', bottom: '24px' } }
    : FIT_VIEW
/** How long the drawing must stay still before it is saved. */
const SAVE_DELAY_MS = 300
const edgeTypes = { removable: RemovableEdge }
const PALETTE: Kind[] = [
  'dns',
  'cdn',
  'limiter',
  'gateway',
  'lb',
  'server',
  'cache',
  'db',
  'shard',
  'replica',
  'queue',
  'worker',
  'storage',
  'files',
  'function',
  'topic',
  'search',
]
const COLUMN: Record<Kind, number> = {
  client: 0,
  dns: 200,
  cdn: 200,
  limiter: 300,
  gateway: 400,
  lb: 400,
  server: 600,
  cache: 820,
  db: 1020,
  shard: 1020,
  queue: 820,
  worker: 1020,
  replica: 1240,
  payment: 820,
  storage: 400,
  topic: 820,
  search: 1240,
  files: 1020,
  function: 600,
}
/** Pieces that share a column with another start lower, so they don't land on top of it. */
const FIRST_ROW: Partial<Record<Kind, number>> = {
  dns: -230,
  queue: 320,
  worker: 320,
  limiter: -110,
  gateway: 150,
  payment: -160,
  shard: -340,
  storage: -330,
  topic: 540,
  search: -220,
}
/** Height of the canvas band each region keeps: São Paulo on top, then Virgínia, then Frankfurt. */
const REGION_BAND = 900
const bandOf = (region: Region) => (Object.keys(REGIONS) as Region[]).indexOf(region)
const TICK_MS = 120
const TOAST_MS = 6000
const LONG_PRESS_MS = 550

type BoardRemoval = Removal<ComponentNode, Edge>
/** What undo puts back: a removal, or the whole drawing as it was before starting over. */
type UndoEntry = BoardRemoval | { reset: Design }

const undoMessage = (entry: UndoEntry) => ('reset' in entry ? 'Desenho recomeçado.' : removalMessage(entry))

/** A fresh id for a piece the player adds. */
const pieceId = (kind: Kind) => `${kind}-${Date.now().toString(36)}`

interface MenuState {
  x: number
  y: number
  target: { node: ComponentNode } | { edge: Edge }
  /** Where focus goes back to when the menu closes: the piece or link it was opened on. */
  opener: HTMLElement | SVGElement | null
}

/** What the board needs to play a level: a career stage or the daily challenge. */
interface Play {
  level: Level
  /** The drawing when no design is saved. */
  start: Architecture
  /** Pieces in the palette. */
  pieces: Kind[]
  unlock: (kind: Kind) => ReturnType<typeof pieceUnlock>
  /** Settings the player can change on the pieces here. */
  settings: Setting[]
  /** Caption of the goals sheet. */
  sheet: string
  /** A design opened from a shared link: shown instead of the saved one, and never saved over it. */
  shared?: ReturnType<typeof parseDesign>
  /** Career phases can be shared as an image and a link. */
  linkable?: boolean
  /** Company id, for its line colour (data-company, DESIGN.md). */
  company?: string
  /** Makes a result worth sharing; the Result then offers to copy it. */
  share?: (stars: number, cost: number, p99Ms: number) => string
  /** An incident (#227): the drawing is read-only until the diagnosis is right, and every run uses its seed. */
  incident?: Incident
  /** A free-mode system: no goals to pass, nothing recorded, the drawing lives on the system. */
  free?: {
    design: SavedDesign | null
    onDesign: (design: unknown) => void
    /** Why the simulation cannot run yet, when it cannot. */
    blocked?: string
  }
}

const DAILY_PIECES: Kind[] = ['client', 'cdn', 'limiter', 'lb', 'server', 'cache', 'db']

function careerPlay(stage: Stage, shared?: Play['shared']): Play {
  return {
    shared,
    linkable: true,
    company: stage.company.id,
    level: stage.level,
    start: startArchitecture(stage),
    pieces: PALETTE,
    unlock: (kind) => pieceUnlock(kind, stage.companyIndex),
    settings: settingsAt(stage.level.id),
    sheet: `Folha ${stage.number}/${stage.company.levels.length + 1}`,
  }
}

function dailyPlay(daily: Daily): Play {
  const { incident } = daily.level
  return {
    level: daily.level,
    // An incident day starts from the broken system, with every piece at hand to fix it.
    start: incident ? daily.level.start! : { nodes: [{ id: 'client', kind: 'client' }], edges: [] },
    pieces: incident ? PALETTE : PALETTE.filter((k) => DAILY_PIECES.includes(k)),
    unlock: () => ({ unlocked: true }),
    settings: [],
    incident,
    sheet: daily.date.split('-').reverse().join('/'),
    share: (stars, cost, p99Ms) => shareText(daily, stars, cost, p99Ms),
  }
}

function incidentPlay(level: IncidentLevel): Play {
  return {
    level,
    start: level.start!,
    pieces: PALETTE,
    unlock: () => ({ unlocked: true }),
    settings: ALL_SETTINGS,
    sheet: 'Incidente',
    incident: level.incident,
  }
}

function freePlay(system: FreeSystem, level: Level, blocked?: string, onDesign: (design: unknown) => void = () => {}): Play {
  return {
    level,
    start: startOf(system),
    pieces: [...PALETTE, 'payment'],
    unlock: () => ({ unlocked: true }),
    settings: ALL_SETTINGS,
    sheet: 'Modo livre',
    free: { design: system.design, onDesign, blocked },
  }
}

const designKey = (level: Level) => `gargalo:design:${level.id}`

interface Design {
  nodes: ComponentNode[]
  edges: Edge[]
  /** Option picked for each code challenge of the level. */
  fixes?: Record<string, string>
}

const NODE_SETTINGS = ['region', 'balance', 'ttl', 'weight', 'cacheTtl', 'jitter', 'dlq'] as const
type NodeSettings = Pick<ArchNode, (typeof NODE_SETTINGS)[number]>

/** What a piece carries besides its kind (region, TTL, weight…), only the ones set. */
function settingsOf(from: NodeSettings): NodeSettings {
  const out: Record<string, unknown> = {}
  for (const key of NODE_SETTINGS) if (from[key] !== undefined && from[key] !== false) out[key] = from[key]
  return out as NodeSettings
}

/** The level's starting architecture laid out in columns, pieces of the same kind stacked. */
function freshDesign(arch: Architecture): Design {
  const nodes = arch.nodes.map((n): ComponentNode => {
    // Kinds that share a column with another (payment above the cache) keep their own row.
    const same = arch.nodes.filter((m) => m.kind === n.kind && regionOf(m) === regionOf(n))
    // Kinds with a row of their own stack downwards from it, so a column of workers stays below the database.
    const row = FIRST_ROW[n.kind]
    const offset = row === undefined ? 120 + (same.indexOf(n) - (same.length - 1) / 2) * 110 : row + same.indexOf(n) * 110
    const y = offset + bandOf(regionOf(n)) * REGION_BAND
    return {
      id: n.id,
      type: 'component',
      position: { x: COLUMN[n.kind], y },
      data: { kind: n.kind, ...settingsOf(n) },
      // The users and pieces run by another company stay on the drawing.
      ...(n.kind === 'client' || SPECS[n.kind].external ? { deletable: false } : {}),
    }
  })
  return {
    nodes,
    edges: arch.edges.map(({ source, target, ...policy }) => ({
      id: `${source}->${target}`,
      source,
      target,
      ...(Object.keys(policy).length ? { data: policy } : {}),
    })),
  }
}

function loadDesign(play: Play): Design {
  if (play.shared) return play.shared
  if (play.free) return (play.free.design as Design | null) ?? freshDesign(play.start)
  const raw = readStorage(designKey(play.level))
  // Storage unavailable or holding something the board cannot draw: start from scratch.
  return (raw && parseDesign(raw, play.level)) || freshDesign(play.start)
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** Fired on the window when the browser refuses to save (storage full or off). */
const SAVE_FAILED = 'gargalo:save-failed'

function save(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    // Everything still works this session; the player is told it will not last.
    window.dispatchEvent(new Event(SAVE_FAILED))
    return false
  }
}

/** Each day's challenge keeps its drawing under this prefix plus the date; only today's can be played. */
const DAILY_DESIGN_PREFIX = 'gargalo:design:diario-'
/** An incident day keeps its hints and diagnosis under this prefix plus the date. */
const DAILY_INCIDENT_PREFIX = incidentStateKey('diario-')

/** Retries, backoff, breaker and idempotency key set on a link (kept in the edge's data). */
const policyOf = (e: Edge): LinkPolicy => (e.data ?? {}) as LinkPolicy

function toArchitecture(nodes: ComponentNode[], edges: Edge[]): Architecture {
  return {
    nodes: nodes.map((n) => ({ id: n.id, kind: n.data.kind, ...settingsOf(n.data) })),
    edges: edges.map((e) => ({ source: e.source, target: e.target, ...policyOf(e) })),
  }
}

/** "3 retries com backoff · breaker · chave de idempotência", or undefined for a plain link. */
function policyLabel(p: LinkPolicy): string | undefined {
  const parts: string[] = []
  if (p.protocol && p.protocol !== 'rest') parts.push(PROTOCOLS[p.protocol].label)
  if (p.retries) parts.push(`${p.retries} ${p.retries === 1 ? 'retry' : 'retries'}${p.backoff ? ' com backoff' : ''}`)
  if (p.breaker) parts.push('breaker')
  if (p.idempotent) parts.push('chave de idempotência')
  return parts.length ? parts.join(' · ') : undefined
}

const pct = (n: number) => `${(n * 100).toFixed(n >= 0.9995 ? 0 : 1).replace('.', ',')}%`
const THRIFTY_PCT = Math.round(THRIFTY_SHARE * 100)
const FAST_PCT = Math.round(FAST_SHARE * 100)
const ms = (n: number) => `${Math.round(n)} ms`
const money = (n: number) => `$${n.toFixed(2).replace('.', ',')}`
const count = (n: number) => Math.round(n).toLocaleString('pt-BR')

const REASONS: [FailureReason, string][] = [
  ['overload', 'sobrecarga'],
  ['down', 'fora do ar'],
  ['noRoute', 'sem rota'],
  ['limited', 'limite (429)'],
  ['breaker', 'circuit breaker aberto'],
  ['flaky', 'falha transitória'],
]

/** "120 por sobrecarga, 30 sem rota", or undefined when nothing was lost. */
function lostByReason(failed: Record<FailureReason, number>, unit = ''): string | undefined {
  const parts = REASONS.filter(([r]) => failed[r] >= 0.5).map(([r, name]) => `${count(failed[r])}${unit} por ${name}`)
  return parts.length ? parts.join(', ') : undefined
}

function hints(summary: RunSummary, ticks: TickResult[], arch: Architecture, level: Level): string[] {
  const total = ticks.reduce((s, t) => s + t.rps, 0) || 1
  const out: string[] = []
  if (summary.failed.noRoute / total > 0.001)
    out.push('Algumas requisições não tinham para onde ir. Confira se os usuários chegam a um servidor e se cada servidor chega ao banco.')
  if (summary.failed.overload / total > 0.001)
    out.push(
      'Algum componente passou da capacidade e começou a descartar requisições. Arraste o controle de tempo, abaixo, até o momento em que algo fica vermelho.',
    )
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
        : 'Nenhuma requisição se perdeu, mas está lento. Componentes perto do limite formam fila; folga de capacidade derruba o p99.',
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

export default function App() {
  // A shared link opens its phase with the sender's design; the saved design stays untouched.
  const [shared, setShared] = useState(() => decodeShare(location.search))
  const [progress, setProgress] = useState<Progress>(() => {
    const saved = loadProgress(readStorage)
    return shared ? { ...saved, current: shared.level.id } : saved
  })
  const [results, setResults] = useState<Results>(() => loadResults(readStorage(RESULTS_KEY), progress.passed))
  const resultsRef = useRef(results)
  /** The screen the URL names; back, forward and the top bar change it through popstate. */
  const [screen, setScreen] = useState<Screen>(() => screenOf(location.pathname, location.search))
  /** Free mode: the list (id null) or a system being played; null while on the career or the daily. */
  const [free, setFree] = useState<{ id: string | null } | null>(() => (screen === 'livre' ? { id: null } : null))
  const [systems, setSystems] = useState<FreeSystem[]>(() => loadSystems(readStorage(FREE_KEY)))
  // The latest saved list, readable from the board's callbacks without re-rendering the app.
  // `render` is false for the board's drawing, which the board already shows.
  const [store] = useState(() => {
    const self = {
      list: systems,
      commit(next: FreeSystem[], render = true) {
        if (next === self.list) return
        self.list = next
        save(FREE_KEY, next)
        if (render) setSystems(next)
      },
    }
    return self
  })
  const [dailyRecord, setDailyRecord] = useState<DailyRecord>(() => loadDaily(readStorage(DAILY_KEY)))
  const dailyRef = useRef(dailyRecord)
  /** The incident on screen (/incidentes/<id>); undefined for the list or another screen. */
  const [incidentId, setIncidentId] = useState(() => (screen === 'incidentes' ? incidentPlace(location.pathname) : undefined))
  /** The daily challenge being played, or null while on the career. */
  const [daily, setDaily] = useState<Daily | null>(() => (screen === 'desafio' ? dailyLevel(localDate(new Date())) : null))
  const [today, setToday] = useState(() => localDate(new Date()))
  // The URL changed (back, forward, a link): show the screen it names.
  useEffect(() => {
    const onPop = () => {
      const next = screenOf(location.pathname, location.search)
      setScreen(next)
      setDaily(next === 'desafio' ? dailyLevel(today) : null)
      setIncidentId(next === 'incidentes' ? incidentPlace(location.pathname) : undefined)
      // Back to /livre keeps the system that was open.
      setFree((f) => (next === 'livre' ? (f ?? { id: null }) : null))
      if (next === 'livre') setSystems(store.list)
      if (next === 'fase') {
        const link = decodeShare(location.search)
        setShared(link)
        if (link) setProgress((prev) => ({ ...prev, current: link.level.id }))
      }
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [today, store])
  // A tab left open past midnight picks up the new day when it is looked at again.
  useEffect(() => {
    const refresh = () => setToday(localDate(new Date()))
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [])
  // Another tab saved progress, results or systems: this one picks them up, so it never writes
  // its older copy over them.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === FREE_KEY || e.key === null) {
        const list = loadSystems(readStorage(FREE_KEY))
        store.list = list
        setSystems(list)
      }
      if (e.key === PASSED_KEY || e.key === RESULTS_KEY || e.key === null) {
        const saved = loadProgress(readStorage).passed
        setProgress((prev) => ({ ...prev, passed: saved }))
        const next = loadResults(readStorage(RESULTS_KEY), saved)
        resultsRef.current = next
        setResults(next)
      }
      if (e.key === DAILY_KEY || e.key === null) {
        const record = loadDaily(readStorage(DAILY_KEY))
        dailyRef.current = record
        setDailyRecord(record)
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [store])

  const [unsaved, setUnsaved] = useState(false)
  useEffect(() => {
    const onFail = () => setUnsaved(true)
    window.addEventListener(SAVE_FAILED, onFail)
    return () => window.removeEventListener(SAVE_FAILED, onFail)
  }, [])

  // Drawings of past daily challenges can never be played again.
  useEffect(() => {
    try {
      for (const key of Object.keys(localStorage))
        if (key.startsWith(DAILY_DESIGN_PREFIX) && key !== `${DAILY_DESIGN_PREFIX}${today}`) localStorage.removeItem(key)
        else if (key.startsWith(DAILY_INCIDENT_PREFIX) && key !== `${DAILY_INCIDENT_PREFIX}${today}`) localStorage.removeItem(key)
    } catch {
      // Storage unavailable: nothing to tidy.
    }
  }, [today])

  const { passed, current } = progress
  const lockedIncident = (() => {
    const incident = incidentId ? findIncident(incidentId) : undefined
    return !!incidentId && (!incident || (!results[`${INCIDENTE_PREFIX}${incident.id}`] && !incidentUnlock(incident, passed).unlocked))
  })()
  // A locked incident shows the list: the URL says so too (replace, so back does not return to it).
  useEffect(() => {
    if (screen === 'incidentes' && lockedIncident) history.replaceState(null, '', pathOf('incidentes'))
  }, [screen, lockedIncident])
  const stage = findStage(current)!
  const { company } = stage

  useEffect(() => {
    save(CURRENT_KEY, current)
  }, [current])

  /** Saves a finished run (passed list and best result) and returns the XP it added. */
  const markPassed = useCallback((id: string, result: LevelResult) => {
    setProgress((prev) => {
      if (prev.passed.includes(id)) return prev
      const next = [...prev.passed, id]
      save(PASSED_KEY, next)
      return { ...prev, passed: next }
    })
    const gain = xpGain(resultsRef.current, id, result)
    const next = record(resultsRef.current, id, result)
    if (next !== resultsRef.current) {
      resultsRef.current = next
      setResults(next)
      save(RESULTS_KEY, next)
    }
    return gain
  }, [])

  /** Saves a solved incident's best result under its own prefix and returns the XP it added. */
  const markIncident = useCallback((id: string, result: LevelResult) => {
    const key = `${INCIDENTE_PREFIX}${id}`
    const gain = xpGain(resultsRef.current, key, result)
    const next = record(resultsRef.current, key, result)
    if (next !== resultsRef.current) {
      resultsRef.current = next
      setResults(next)
      save(RESULTS_KEY, next)
    }
    return gain
  }, [])

  /** Saves a finished daily run, keeping the best stars of the date, and returns the XP it added. */
  const markDaily = useCallback((date: string, result: LevelResult) => {
    const before = dailyRef.current
    if (result.stars === 0 || result.stars <= (before[date] ?? 0)) return 0
    const next = { ...before, [date]: result.stars }
    dailyRef.current = next
    setDailyRecord(next)
    save(DAILY_KEY, next)
    return dailyXp(next, date) - dailyXp(before, date)
  }, [])

  /** The level the player just opened from the phases list: the new board's Fases button takes the focus. */
  const focusLevel = useRef<string | null>(null)
  const play = (levelId: string) => {
    focusLevel.current = levelId
    setShared(null)
    setProgress((prev) => ({ ...prev, current: levelId }))
    navigate(pathOf('fase'))
  }
  const backToCareer = () => navigate(pathOf('fase'))
  const saveDesign = (id: string, design: unknown) => store.commit(updateDesign(store.list, id, design), false)
  const openFreeList = () => {
    setFree({ id: null })
    navigate(pathOf('livre'))
  }
  const openSystem = (id: string) => {
    setSystems(store.list)
    setFree({ id })
  }
  const createFree = (templateId?: string) => {
    const t = TEMPLATES.find((x) => x.id === templateId)
    const { list, system } = createSystem(store.list, {
      ...(t ? { name: t.name, traffic: t.traffic, question: t.question, template: t.id, design: t.start ? freshDesign(t.start) : null } : {}),
    })
    store.commit(list)
    setFree({ id: system.id })
  }
  const importFree = (text: string): string | null => {
    const result = importSystem(text)
    if (!result.ok) return result.error
    store.commit([...store.list, result.system])
    return null
  }
  const system = free?.id ? systems.find((s) => s.id === free.id) : undefined
  const freeLevel = useMemo(() => (system ? levelOf(system) : null), [system])
  const days = streak(dailyRecord, today)
  const all = stages()
  const nextStage = all[all.findIndex((s) => s.level.id === stage.level.id) + 1]

  const profile = (
    <>
      {unsaved && (
        <div className="toast toast--notice save-warning" role="status">
          <span>O navegador não deixou salvar: o que você fizer nesta aba some quando ela fechar.</span>
          <button type="button" onClick={() => setUnsaved(false)}>
            Ok
          </button>
        </div>
      )}
    </>
  )

  const top = <TopBar screen={screen} />

  if (screen === 'carreira' || screen === 'perfil')
    return (
      <>
        {top}
        <Suspense fallback={null}>
          {screen === 'carreira' ? (
            <CareerMap passed={passed} results={results} current={current} onPlay={play} />
          ) : (
            <Profile passed={passed} results={results} daily={dailyRecord} learned={loadLearned()} today={today} />
          )}
        </Suspense>
        {profile}
      </>
    )

  if (screen === 'incidentes') {
    const incident = incidentId ? findIncident(incidentId) : undefined
    if (!incident || lockedIncident)
      return (
        <>
          {top}
          <Suspense fallback={null}>
            <Incidents results={results} passed={passed} onOpen={(id) => navigate(`${pathOf('incidentes')}/${encodeURIComponent(id)}`)} />
          </Suspense>
          {profile}
        </>
      )
    return (
      <div className="shell">
        {top}
        <ReactFlowProvider key={incident.id}>
          {profile}
          <Board
            play={incidentPlay(incident)}
            onPassed={markIncident}
            passed={passed}
            onPlayLevel={play}
            where="Incidente"
            links={
              <span className="levels__links">
                <button type="button" className="levels__map" onClick={() => navigate(pathOf('incidentes'))}>
                  Todos os incidentes
                </button>
              </span>
            }
          />
        </ReactFlowProvider>
      </div>
    )
  }

  // The other screens are in the top bar; the title block keeps only the way back.
  const backLink = (
    <span className="levels__links">
      <button type="button" className="levels__map" onClick={backToCareer}>
        Voltar à carreira
      </button>
    </span>
  )
  const streakNote = days > 0 && (
    <p className="levels__streak">
      Sequência: {days} {days === 1 ? 'dia' : 'dias'}
    </p>
  )

  if (free && !system)
    return (
      <>
        {top}
        {profile}
        <Suspense fallback={null}>
          <FreeSystems
            systems={systems}
            onOpen={openSystem}
            onCreate={createFree}
            onRename={(id, name) => store.commit(renameSystem(store.list, id, name))}
            onDuplicate={(id) => store.commit(duplicateSystem(store.list, id).list)}
            onDelete={(id) => store.commit(deleteSystem(store.list, id))}
            onImport={importFree}
            onClose={backToCareer}
          />
        </Suspense>
      </>
    )

  if (system && freeLevel) {
    const errors = validateTraffic(system.traffic)
    return (
      <div className="shell">
        {top}
        <ReactFlowProvider key={freeLevel.id}>
          {profile}
          <Board
            play={freePlay(system, freeLevel, errors[0], (design) => saveDesign(system.id, design))}
            onPassed={() => 0}
            passed={passed}
            onPlayLevel={play}
            where="Modo livre"
            links={
              <span className="levels__links">
                <button type="button" className="levels__map" onClick={openFreeList}>
                  Meus sistemas
                </button>
                <button type="button" className="levels__map" onClick={backToCareer}>
                  Voltar à carreira
                </button>
              </span>
            }
            traffic={<TrafficEditor traffic={system.traffic} errors={errors} onChange={(t) => store.commit(updateTraffic(store.list, system.id, t))} />}
          />
        </ReactFlowProvider>
      </div>
    )
  }

  if (daily)
    return (
      <div className="shell">
        {top}
        <ReactFlowProvider key={daily.level.id}>
          {profile}
          <Board
            play={dailyPlay(daily)}
            onPassed={(_, result) => markDaily(daily.date, result)}
            passed={passed}
            onPlayLevel={play}
            where={daily.date.split('-').reverse().join('/')}
            note={streakNote}
            links={backLink}
          />
        </ReactFlowProvider>
      </div>
    )

  return (
    <div className="shell">
      {top}
      <ReactFlowProvider key={stage.level.id}>
        {profile}
        <Board
          play={careerPlay(stage, shared?.level.id === stage.level.id ? shared.design : undefined)}
          onPassed={markPassed}
          passed={passed}
          onPlayLevel={play}
          where={`Empresa ${stage.companyIndex + 1} · ${company.name}`}
          note={streakNote}
          next={nextStage && levelStatus(nextStage.level.id, passed) !== 'locked' ? () => play(nextStage.level.id) : undefined}
          yard={!nextStage ? 'none' : levelStatus(nextStage.level.id, passed) === 'locked' ? 'locked' : 'open'}
          focusPhases={() => {
            // Asked once, when the new board mounts: a level picked from the list gives focus back to Fases.
            const picked = focusLevel.current === stage.level.id
            focusLevel.current = null
            return picked
          }}
          phases={
            <nav className="levels" aria-label={`Fases da empresa ${company.name}`}>
              {[...company.levels, company.boss].map((l, i) => {
                const status = levelStatus(l.id, passed)
                const isBoss = l === company.boss
                const current = l.id === stage.level.id
                return (
                  <button
                    key={l.id}
                    className={`${current ? 'is-current' : ''}${isBoss ? ' is-boss' : ''}`}
                    aria-current={current ? 'step' : undefined}
                    disabled={status === 'locked'}
                    title={status === 'locked' ? (isBoss ? 'Conclua as fases da empresa para enfrentar o chefão' : 'Conclua a fase anterior') : undefined}
                    onClick={() => play(l.id)}
                  >
                    <span className="levels__n">{i + 1}</span>
                    <span className="levels__title">
                      {l.title}
                      {isBoss && <span className="levels__boss">Chefão</span>}
                    </span>
                    {status === 'done' && (
                      <span className="levels__marks">
                        <span className="tick" aria-label="concluída">
                          ✓
                        </span>
                        {results[l.id] && <Stars count={results[l.id].stars} />}
                      </span>
                    )}
                    {status === 'locked' && <LockIcon label="bloqueada" />}
                  </button>
                )
              })}
            </nav>
          }
        />
      </ReactFlowProvider>
    </div>
  )
}

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** What the right panel shows when no piece, link or code is open there. */
type Side = 'goals' | 'traffic'

type BoardProps = {
  play: Play
  /** Where the level sits (company, daily, free mode), above its title. */
  where: string
  note?: ReactNode
  /** The way back (to the career, to the free systems), beside the title; the other screens are in the top bar. */
  links?: ReactNode
  /** The company's phases, listed in the Fases popover. */
  phases?: ReactNode
  /** The free system's traffic editor, opened in the right panel by Tráfego. */
  traffic?: ReactNode
  /** Opens the next phase, when there is one and it is open. */
  next?: () => void
  /** A career phase: the yard strip of its steps, with where the next phase stands. */
  yard?: YardInput['next']
  /** Asked on mount: whether the Fases button takes the focus (a phase was just picked from the list). */
  focusPhases?: () => boolean
  onPassed: (id: string, result: LevelResult) => number
  /** Career levels passed: a piece's ficha locks the levels still closed. */
  passed: Passed
  /** Opens a career level, from a piece's ficha. */
  onPlayLevel: (levelId: string) => void
}

/** One level's editor and simulation. Remounted per level so each starts from its saved design. */
function Board({ play, where, note, links, phases, traffic, next, yard, focusPhases, onPassed, passed, onPlayLevel }: BoardProps) {
  const { level } = play
  const { fitView, setCenter, getNode, getZoom } = useReactFlow()
  /** Id of a just-added node to bring into view once React Flow has measured it. */
  const pendingFit = useRef<string | null>(null)
  // An incident not yet diagnosed always opens as it broke: a drawing saved before (another day's
  // challenge, an older version) may miss the culprit, and the drawing cannot change until the diagnosis.
  const [initial] = useState(() =>
    play.incident && !loadIncidentState(readStorage(incidentStateKey(play.level.id))).diagnosed ? freshDesign(play.start) : loadDesign(play),
  )
  const [nodes, setNodes, onNodesChange] = useNodesState<ComponentNode>(initial.nodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initial.edges)
  const [fixes, setFixes] = useState<Record<string, string>>(() => initial.fixes ?? {})
  /** Id of the code challenge whose code is open on the side panel. */
  const [codeId, setCodeId] = useState<string | null>(null)
  const [run, setRun] = useState<{ ticks: TickResult[]; summary: RunSummary } | null>(null)
  /** How many simulated seconds are on screen; scrubbable once the run ends. */
  const [shown, setShown] = useState(0)
  const [playing, setPlaying] = useState(false)
  /** A run is being computed: the drawing waits for its result. */
  const [computing, setComputing] = useState(false)
  /** Bumped whenever a run in progress stops mattering (the drawing changed, the board closed). */
  const runId = useRef(0)
  useEffect(() => () => void runId.current++, [])
  const running = playing && run !== null && shown < run.ticks.length

  const finished = run !== null && !running
  const tick = run && shown > 0 ? run.ticks[shown - 1] : undefined
  const { incident } = play
  // The outage as the alert saw it: the drawing the incident opens with, at the incident's seed.
  const outage = useMemo(() => (incident ? runLevel(play.start, level, incident.seed).ticks : null), [incident, play.start, level])
  const [incidentState, setIncidentState] = useState<IncidentState>(() =>
    incident ? loadIncidentState(readStorage(incidentStateKey(level.id))) : FRESH_INCIDENT,
  )
  const updateIncident = (next: IncidentState) => {
    setIncidentState(next)
    save(incidentStateKey(level.id), next)
  }
  /** Until the diagnosis is right, an incident's drawing is only there to be read. */
  const diagnosed = !incident || incidentState.diagnosed
  /** Before any run, the pieces down or saturated show for free; the first hint shows every piece as the outage left it. */
  const last = incident && !diagnosed ? outage?.at(-1) : undefined
  const shownTick = tick ?? (last && (incidentState.hints >= 1 ? last : symptomTick(last)))
  // The design as the engine sees it. Moving or selecting pieces leaves it as it was, so it keeps its
  // identity and nothing that reads it is redone on every frame of a drag.
  const designJson = JSON.stringify({ ...toArchitecture(nodes, edges), ...(Object.keys(fixes).length ? { fixes } : {}) })
  const arch = useMemo((): Architecture => JSON.parse(designJson), [designJson])
  const cost = totalCost(arch)

  const onDesign = useRef(play.free?.onDesign)
  // The drawing is saved once it stops changing for a moment, and at once when the board closes.
  const pendingSave = useRef<(() => void) | null>(null)
  useEffect(() => {
    pendingSave.current = () => {
      if (play.shared) return
      if (onDesign.current) onDesign.current({ nodes, edges })
      else save(designKey(level), { nodes, edges, fixes })
    }
    const id = setTimeout(() => {
      pendingSave.current?.()
      pendingSave.current = null
    }, SAVE_DELAY_MS)
    return () => clearTimeout(id)
  }, [level, nodes, edges, fixes, play.shared])
  useEffect(() => {
    const flush = () => {
      pendingSave.current?.()
      pendingSave.current = null
    }
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [])

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setShown((s) => s + 1), TICK_MS)
    return () => clearInterval(id)
  }, [running])

  const recorded = useRef<typeof run>(null)
  const [gain, setGain] = useState(0)
  /** An incident's stars come from its hints and diagnosis, not from budget and speed. */
  const incidentResult = incident ? incidentStars(true, incidentState) : undefined
  useEffect(() => {
    if (play.free || !finished || !run.summary.passed.all || recorded.current === run) return
    recorded.current = run
    const result = resultOf(run.summary, level)
    setGain(onPassed(level.id, incidentResult === undefined ? result : { ...result, stars: incidentResult }))
  }, [finished, run, onPassed, level, play.free, incidentResult])

  const editable = !running && !computing && diagnosed
  const clearRun = useCallback(() => {
    runId.current++
    setComputing(false)
    setRun(null)
    setShown(0)
    setPlaying(false)
  }, [])
  // A free system whose traffic changed no longer has the run on screen to show.
  const lastLevel = useRef(level)
  useEffect(() => {
    if (lastLevel.current === level) return
    lastLevel.current = level
    clearRun()
  }, [level, clearRun])

  // Removal, undo and the context menu. Every removal goes through `commitRemoval`.
  const nodesRef = useRef(nodes)
  const edgesRef = useRef(edges)
  useEffect(() => {
    nodesRef.current = nodes
    edgesRef.current = edges
  }, [nodes, edges])
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([])
  const [toast, setToast] = useState<UndoEntry | null>(null)
  /** Why the last connection the player tried was refused. */
  const [notice, setNotice] = useState<string | null>(null)
  // Over the canvas: the brief card, the phases popover and the right panel (goals and result, or traffic).
  const [briefOpen, setBriefOpen] = useState(true)
  // The brief counts as read once the player puts it away (Recolher, Briefing, or Rodar), and stays read.
  const [briefRead, setBriefRead] = useState(false)
  if (!briefRead && !briefOpen) setBriefRead(true)
  const [firstFitOptions] = useState(firstFit)
  const [phasesOpen, setPhasesOpen] = useState(false)
  const [side, setSide] = useState<Side | null>(null)
  const phasesButton = useRef<HTMLButtonElement>(null)
  const phasesList = useRef<HTMLDivElement>(null)
  const goalsButton = useRef<HTMLButtonElement>(null)
  const sideRef = useRef<HTMLElement>(null)
  const sideTitle = useRef<HTMLHeadingElement>(null)
  /** Where focus goes back to when the right panel closes. */
  const sideOpener = useRef<HTMLElement | null>(null)
  const focusSide = useRef(false)
  useEffect(() => {
    if (focusPhases?.()) phasesButton.current?.focus()
  }, [focusPhases])
  useEffect(() => {
    if (!phasesOpen) return
    const list = phasesList.current
    ;(list?.querySelector<HTMLElement>('[aria-current="step"]') ?? list?.querySelector<HTMLElement>('button:not(:disabled)'))?.focus()
  }, [phasesOpen])
  const closePhases = () => {
    setPhasesOpen(false)
    phasesButton.current?.focus()
  }
  // Arrows, Home and End move through the open phases; Escape closes the list and nothing under it.
  const onPhasesKey = (e: ReactKeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      closePhases()
      return
    }
    const buttons = [...(phasesList.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])]
    const i = stepIndex(e.key, buttons.indexOf(document.activeElement as HTMLButtonElement), buttons.length)
    if (i === null) return
    e.preventDefault()
    buttons[i].focus()
  }
  const canvasRef = useRef<HTMLDivElement>(null)
  /** Fits the drawing into the part of the canvas no panel covers: the title block, the open brief and the right panel. */
  const fitFree = useCallback(
    (focusId?: string | null) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const box = canvas.getBoundingClientRect()
      const shown = (sel: string) => {
        const el = document.querySelector<HTMLElement>(sel)
        return el && !el.hidden ? el.getBoundingClientRect() : null
      }
      const wide = window.matchMedia('(min-width: 641px)').matches
      const brief = shown('#brief')
      const side = shown('#side')
      const head = document.querySelector('.phase__actions')?.getBoundingClientRect()
      const gap = 24
      const padding = wide
        ? {
            top: (head ? head.bottom - box.top : 0) + gap,
            left: brief ? brief.right - box.left + gap : gap,
            right: side ? box.right - side.left + gap : gap,
            bottom: gap,
          }
        : // On a phone the brief and the panel are sheets over the bottom of the canvas.
          {
            top: (head ? head.bottom - box.top : 0) + gap,
            left: gap,
            right: gap,
            bottom: Math.max(...[brief, side].map((r) => (r ? box.bottom - r.top : 0))) + gap,
          }
      // Wide: never smaller than a legible card; a big drawing is panned instead of shrunk to dots.
      const duration = prefersReducedMotion() ? 0 : 250
      void fitView({ padding, maxZoom: 1, ...(wide ? { minZoom: 0.55 } : {}), duration }).then(() => {
        // The zoom floor left the drawing bigger than the free area: keep the piece just added on screen.
        const node = focusId && wide && getZoom() <= 0.551 ? getNode(focusId) : undefined
        if (node?.measured?.width)
          void setCenter(node.position.x + node.measured.width / 2, node.position.y + (node.measured.height ?? 0) / 2, { zoom: getZoom(), duration })
      })
    },
    [fitView, setCenter, getNode, getZoom],
  )

  useEffect(() => {
    const added = nodes.find((n) => n.id === pendingFit.current)
    if (!added?.measured?.width) return
    pendingFit.current = null
    fitFree(added.id)
  }, [nodes, fitFree])

  // Folding or opening the brief frees or covers the left of the canvas.
  const firstBrief = useRef(true)
  useEffect(() => {
    if (firstBrief.current) firstBrief.current = false
    else fitFree()
  }, [briefOpen, fitFree])
  const [menu, setMenu] = useState<MenuState | null>(null)
  const [dragging, setDragging] = useState(false)
  const [overTrash, setOverTrash] = useState(false)
  const trashRef = useRef<HTMLDivElement>(null)
  const dragStart = useRef(new Map<string, { x: number; y: number }>())

  const commitRemoval = useCallback(
    (removal: BoardRemoval) => {
      if (isEmptyRemoval(removal)) return
      const after = applyRemoval(nodesRef.current, edgesRef.current, removal)
      setNodes(after.nodes)
      setEdges(after.edges)
      setUndoStack((st) => pushBounded(st, removal))
      setToast(removal)
      clearRun()
    },
    [setNodes, setEdges, clearRun],
  )

  const remove = useCallback(
    (nodeIds: string[], edgeIds: string[] = []) => {
      if (!editable) return
      commitRemoval(planRemoval(nodesRef.current, edgesRef.current, nodeIds, edgeIds))
    },
    [editable, commitRemoval],
  )

  const undo = useCallback(() => {
    if (!editable) return
    const last = undoStack.at(-1)
    if (!last) return
    setUndoStack((st) => st.slice(0, -1))
    setToast(null)
    clearRun()
    if ('reset' in last) {
      setNodes(last.reset.nodes)
      setEdges(last.reset.edges)
      setFixes(last.reset.fixes ?? {})
      return
    }
    // A piece the drawing takes only once does not come back when another took its place.
    const count = new Map<Kind, number>()
    for (const n of nodesRef.current) count.set(n.data.kind, (count.get(n.data.kind) ?? 0) + 1)
    const refused: Kind[] = []
    const back = undoRemoval(nodesRef.current, edgesRef.current, last, (n) => {
      const seen = (count.get(n.data.kind) ?? 0) + 1
      if (seen > (SPECS[n.data.kind].maxCount ?? Infinity)) {
        refused.push(n.data.kind)
        return false
      }
      count.set(n.data.kind, seen)
      return true
    })
    setNodes(back.nodes)
    setEdges(back.edges)
    if (refused.length) setNotice(`${SPECS[refused[0]].label} já está no desenho e só cabe um: o que foi removido não voltou.`)
  }, [editable, undoStack, setNodes, setEdges, clearRun])

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), TOAST_MS)
    return () => clearTimeout(id)
  }, [toast])

  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(null), TOAST_MS)
    return () => clearTimeout(id)
  }, [notice])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'z' || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return
      if (isTyping(e.target) || dialogOpen()) return
      e.preventDefault()
      undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo])

  const editor: Editor = useMemo(() => ({ editable, remove }), [editable, remove])

  /** React Flow's Delete/Backspace: do the removal ourselves so it can be undone. */
  const onBeforeDelete: OnBeforeDelete<ComponentNode, Edge> = useCallback(
    async ({ nodes: ns, edges: es }) => {
      remove(
        ns.map((n) => n.id),
        es.map((e) => e.id),
      )
      return false
    },
    [remove],
  )

  const isOverTrash = (event: Event | { clientX: number; clientY: number }) => {
    const p = eventPoint(event)
    const rect = trashRef.current?.getBoundingClientRect()
    return !!p && !!rect && pointInRect(p.x, p.y, rect)
  }

  const onNodeDragStart: OnNodeDrag<ComponentNode> = (_e, _node, dragged) => {
    dragStart.current = new Map(dragged.map((n) => [n.id, { ...n.position }]))
    setDragging(dragged.some((n) => n.deletable !== false))
  }

  const onNodeDrag: OnNodeDrag<ComponentNode> = (event, _node, dragged) => {
    const removable = dragged.some((n) => n.deletable !== false)
    setOverTrash(editable && removable && isOverTrash(event))
  }

  const onNodeDragStop: OnNodeDrag<ComponentNode> = (event, _node, dragged) => {
    const drop = editable && isOverTrash(event)
    setOverTrash(false)
    setDragging(false)
    if (!drop) return
    // Undo should put pieces back where they were before the drag, not on the trash.
    const before = nodesRef.current.map((n) => {
      const pos = dragStart.current.get(n.id)
      return pos ? { ...n, position: pos } : n
    })
    commitRemoval(
      planRemoval(
        before,
        edgesRef.current,
        dragged.map((n) => n.id),
      ),
    )
  }

  const openMenu = useCallback(
    (x: number, y: number, target: MenuState['target'], opener: Element | null) => {
      if (!editable) return
      if ('node' in target && target.node.deletable === false) return
      // Keyboard-opened menus (Shift+F10) report 0,0: open at the element instead.
      if (x === 0 && y === 0 && opener) {
        const r = opener.getBoundingClientRect()
        x = r.left + r.width / 2
        y = r.top + r.height / 2
      }
      setMenu({ x, y, target, opener: opener instanceof HTMLElement || opener instanceof SVGElement ? opener : null })
    },
    [editable],
  )
  const onNodeContextMenu = useCallback(
    (e: ReactMouseEvent, node: ComponentNode) => {
      e.preventDefault()
      openMenu(e.clientX, e.clientY, { node }, e.currentTarget as Element)
    },
    [openMenu],
  )
  const onEdgeContextMenu = useCallback(
    (e: ReactMouseEvent, edge: Edge) => {
      e.preventDefault()
      openMenu(e.clientX, e.clientY, { edge }, e.currentTarget as Element)
    },
    [openMenu],
  )
  const onEdgesChangeWhenEditable: typeof onEdgesChange = useCallback(
    (changes) => {
      if (editable) onEdgesChange(changes)
    },
    [editable, onEdgesChange],
  )
  const closeMenuOnMove = useCallback(() => setMenu(null), [])

  const closeMenu = useCallback(() => {
    setMenu((m) => {
      // A removed piece took its focus with it: the canvas gets it back.
      if (m?.opener?.isConnected) m.opener.focus()
      else canvasRef.current?.focus()
      return null
    })
  }, [])

  const duplicate = (node: ComponentNode) => {
    if (!canAdd(node.data.kind)) return
    clearRun()
    const id = pieceId(node.data.kind)
    setNodes((ns) => [
      ...ns.map((n) => (n.selected ? { ...n, selected: false } : n)),
      {
        id,
        type: 'component',
        position: { x: node.position.x + 32, y: node.position.y + 32 },
        data: { kind: node.data.kind, ...settingsOf(node.data) },
        selected: true,
      },
    ])
  }

  const menuItems = (target: MenuState['target']): MenuItem[] =>
    'node' in target
      ? [
          ...(canAdd(target.node.data.kind) ? [{ label: 'Duplicar', onSelect: () => duplicate(target.node) }] : []),
          { label: 'Remover', onSelect: () => remove([target.node.id]) },
        ]
      : [{ label: 'Remover', onSelect: () => remove([], [target.edge.id]) }]

  // Long-press opens the menu on touch screens that never fire contextmenu (iOS).
  const longPress = useRef<{ timer: number; x: number; y: number } | null>(null)
  const cancelLongPress = () => {
    if (longPress.current) clearTimeout(longPress.current.timer)
    longPress.current = null
  }
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    cancelLongPress()
    if (e.pointerType !== 'touch' || !editable) return
    const el = e.target as Element
    const nodeEl = el.closest<HTMLElement>('.react-flow__node')
    const edgeEl = el.closest<HTMLElement>('.react-flow__edge')
    const { clientX: x, clientY: y } = e
    const timer = window.setTimeout(() => {
      longPress.current = null
      const node = nodeEl && nodesRef.current.find((n) => n.id === nodeEl.dataset.id)
      const edge = edgeEl && edgesRef.current.find((ed) => ed.id === edgeEl.dataset.id)
      if (node) openMenu(x, y, { node }, nodeEl)
      else if (edge) openMenu(x, y, { edge }, null)
    }, LONG_PRESS_MS)
    longPress.current = { timer, x, y }
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const lp = longPress.current
    if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 8) cancelLongPress()
  }

  const isValidConnection: IsValidConnection = useCallback((c) => canConnect(arch, c.source, c.target, level), [arch, level])

  // A drop on a piece that refuses the link says why instead of silently doing nothing.
  /** Where a link started when it is made by clicking one handle and then another. */
  const clickStart = useRef<{ nodeId: string; handleType: 'source' | 'target' } | null>(null)
  const onClickConnectStart: OnConnectStart = (_event, { nodeId, handleType }) => {
    clickStart.current = nodeId && handleType ? { nodeId, handleType } : null
  }
  const onClickConnectEnd: OnConnectEnd = (event) => {
    const start = clickStart.current
    clickStart.current = null
    const end = event.target instanceof Element ? event.target.closest<HTMLElement>('.react-flow__node')?.dataset.id : undefined
    if (!start || !end || end === start.nodeId) return
    const [source, target] = start.handleType === 'target' ? [end, start.nodeId] : [start.nodeId, end]
    const why = connectRefusal(arch, source, target, level)
    if (why) setNotice(why)
  }

  const onConnectEnd: OnConnectEnd = (_event, state) => {
    if (state.isValid || !state.fromNode || !state.toNode) return
    const [source, target] = state.fromHandle?.type === 'target' ? [state.toNode.id, state.fromNode.id] : [state.fromNode.id, state.toNode.id]
    setNotice(connectRefusal(arch, source, target, level))
  }

  const onConnect = useCallback(
    (c: Connection) => {
      if (edgesRef.current.length >= MAX_EDGES) {
        setNotice(`Cabem até ${MAX_EDGES} ligações num desenho.`)
        return
      }
      setNotice(null)
      clearRun()
      // The same id the links a level starts with have, so undo and saving see one link per pair.
      setEdges((es) => addEdge({ ...c, id: `${c.source}->${c.target}` }, es))
    },
    [setEdges, clearRun],
  )

  const atMax = (kind: Kind) => nodes.filter((n) => n.data.kind === kind).length >= (SPECS[kind].maxCount ?? Infinity)
  /** Whether one more piece of `kind` fits the drawing. */
  const canAdd = (kind: Kind) => !atMax(kind) && nodes.length < MAX_NODES

  const addComponent = (kind: Kind) => {
    if (atMax(kind)) return
    if (nodes.length >= MAX_NODES) {
      setNotice(`Cabem até ${MAX_NODES} peças num desenho.`)
      return
    }
    clearRun()
    const id = pieceId(kind)
    // The first spot of the piece's column that no other card covers (cards are about 184 x 90).
    const x = COLUMN[kind]
    let y = FIRST_ROW[kind] ?? 20
    while (nodes.some((n) => Math.abs(n.position.x - x) < 190 && Math.abs(n.position.y - y) < 100)) y += 100
    setNodes((ns) => [...ns, { id, type: 'component', position: { x, y }, data: { kind } }])
    pendingFit.current = id
  }

  // Concepts panel: the single selected piece, or a kind opened from the parts list.
  const [listInfo, setListInfo] = useState<{ kind: Kind; opener: HTMLElement } | null>(null)
  const closeListInfo = useCallback(() => setListInfo(null), [])
  const selected = nodes.filter((n) => n.selected)
  const selectedEdges = edges.filter((e) => e.selected)
  const selectedLink = selected.length === 0 && selectedEdges.length === 1 ? selectedEdges[0] : undefined
  const codeChallenge = level.code?.find((c) => c.id === codeId)
  /** The picked code divides on its own, so the player has no say in it. */
  const forcedBalance = !!level.code?.some((c) => c.options.some((o) => o.balance && o.id === fixes[c.id]))
  /** Whether the player may change `setting` on this piece here. */
  const offers = (node: ComponentNode, setting: Setting) => play.settings.includes(setting) && !!SPECS[node.data.kind].settings?.includes(setting)
  /** The balancing piece that sends to `id`, if any. */
  const balancerOf = (id: string) => arch.edges.find((e) => e.target === id && SPECS[arch.nodes.find((n) => n.id === e.source)!.kind].balances)?.source
  /** Share of its balancer's traffic `id` gets from its weight. */
  const weightShare = (id: string) => {
    const siblings = arch.edges.filter((e) => e.source === balancerOf(id)).map((e) => arch.nodes.find((n) => n.id === e.target)!)
    const total = siblings.reduce((sum, n) => sum + (n.weight ?? DEFAULT_WEIGHT), 0)
    return total > 0 ? (arch.nodes.find((n) => n.id === id)!.weight ?? DEFAULT_WEIGHT) / total : 0
  }
  /** Changes some settings of one piece. */
  const setSetting = (id: string, change: NodeSettings) => {
    clearRun()
    setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...change } } : n)))
  }
  const inspected = listInfo?.kind ?? (selected.length === 1 ? selected[0].data.kind : null)
  // The goals or the traffic stay chosen under a piece, a link or code opened over them, but only show once those close.
  const sideShown = !!side && !codeChallenge && !inspected && !selectedLink

  // On a phone the result sheet rises over the bottom of the canvas: reframe the drawing above it.
  useEffect(() => {
    if ((sideShown || finished) && !window.matchMedia('(min-width: 641px)').matches) fitFree()
  }, [sideShown, finished, fitFree])
  // What the selected server runs, written from where its open links go.
  const inspectedCode =
    !listInfo && selected.length === 1 && selected[0].data.kind === 'server'
      ? serverCode(
          openEdges(arch, level)
            .filter((e) => e.source === selected[0].id)
            .map((edge) => ({ kind: arch.nodes.find((n) => n.id === edge.target)!.kind, edge })),
          Object.fromEntries(endpointsOf(level).map((e) => [e.class, e.route])),
        )
      : undefined

  /** Opens a kind's ficha. From a piece of the drawing (`keepSelection`), closing it comes back to that piece. */
  const openInfo = (kind: Kind, opener: HTMLElement, keepSelection = false) => {
    setCodeId(null)
    if (!keepSelection) {
      setNodes((ns) => ns.map((n) => (n.selected ? { ...n, selected: false } : n)))
      setEdges((es) => es.map((e) => (e.selected ? { ...e, selected: false } : e)))
    }
    setListInfo({ kind, opener })
  }

  const closeInfo = useCallback(() => {
    if (listInfo) {
      setListInfo(null)
      // After the render: an opener in the right panel is shown again only once this panel goes.
      requestAnimationFrame(() => listInfo.opener.isConnected && listInfo.opener.focus())
      return
    }
    setNodes((ns) => (ns.some((n) => n.selected) ? ns.map((n) => (n.selected ? { ...n, selected: false } : n)) : ns))
  }, [listInfo, setNodes])

  /** Opens the goals or traffic in the right panel, over whatever piece, link or code was open there. */
  const openSide = (mode: Side, opener: Element | null, focus = true) => {
    sideOpener.current = opener instanceof HTMLElement ? opener : null
    focusSide.current = focus
    setPhasesOpen(false)
    setListInfo(null)
    setCodeId(null)
    setNodes((ns) => (ns.some((n) => n.selected) ? ns.map((n) => (n.selected ? { ...n, selected: false } : n)) : ns))
    setEdges((es) => (es.some((e) => e.selected) ? es.map((e) => (e.selected ? { ...e, selected: false } : e)) : es))
    setSide(mode)
  }
  const closeSide = useCallback(() => {
    setSide(null)
    const back = sideOpener.current
    ;(back?.isConnected && !(back as HTMLButtonElement).disabled ? back : goalsButton.current)?.focus()
  }, [])
  // A panel hidden under a piece, a link or code comes back to the front; only the one in view closes.
  const toggleSide = (mode: Side, opener: HTMLElement) => (side === mode && sideShown ? closeSide() : openSide(mode, opener))
  useEffect(() => {
    if (!side || !focusSide.current) return
    focusSide.current = false
    sideTitle.current?.focus()
  }, [side])

  const onSelectionChange: OnSelectionChangeFunc = useCallback(({ nodes: picked }) => {
    if (picked.length > 0) {
      setListInfo(null)
      setCodeId(null)
    }
  }, [])

  const reset = () => {
    const fresh = freshDesign(play.start)
    const before: UndoEntry = { reset: { nodes: nodesRef.current, edges: edgesRef.current, fixes } }
    setNodes(fresh.nodes)
    setEdges(fresh.edges)
    setUndoStack((st) => pushBounded(st, before))
    setToast(before)
    setFixes({})
    setCodeId(null)
    clearRun()
  }

  const start = () => {
    if (play.free?.blocked || computing || !diagnosed) return
    setMenu(null)
    setGain(0)
    // The run takes the stage: the brief folds away and the goals open to follow it, focus staying on Rodar.
    setBriefOpen(false)
    // A piece or link open in the panel stays (it shows its run numbers); the goals come back when it closes.
    if (side !== 'goals') {
      sideOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      setPhasesOpen(false)
      setSide('goals')
    }
    if (window.matchMedia('(min-width: 641px)').matches) {
      const panel = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--inspector-width')) || 0
      fitView({
        padding: { top: '120px', bottom: '24px', left: '24px', right: `${panel + 48}px` },
        maxZoom: 1,
        minZoom: 0.55,
        duration: prefersReducedMotion() ? 0 : 250,
      })
    }
    const id = ++runId.current
    setComputing(true)
    // An incident judges the fix on the very traffic of the outage.
    void runInBackground(arch, level, incident ? incident.seed : Date.now() & 0xffff).then((result) => {
      if (runId.current !== id) return
      setComputing(false)
      setRun(result)
      setShown(0)
      setPlaying(true)
    })
  }

  // Multi-region levels (or designs already spread out) show the regions on the canvas.
  const regionChoices = useMemo(() => {
    const used = nodes.map((n) => regionOf({ id: n.id, ...n.data })).filter((_, i) => !SPECS[nodes[i].data.kind].global)
    const all = new Set<Region>([...levelRegions(level), ...used])
    return levelRegions(level).length > 1 || used.some((r) => r !== HOME_REGION) ? (Object.keys(REGIONS) as Region[]).filter((r) => all.has(r)) : []
  }, [nodes, level])
  const multiRegion = regionChoices.length > 0

  // A piece keeps its display object until the piece, its numbers on screen or the level change,
  // so a drag re-renders the piece being dragged and not the others.
  const [cardCache] = useState(() => new WeakMap<ComponentNode, { stats?: NodeStats; level: Level; card: ComponentNode }>())
  const displayNodes = useMemo((): (ComponentNode | RegionAreaNode)[] => {
    const cards = nodes.map((n) => {
      const stats = shownTick?.nodes[n.id]
      const kept = cardCache.get(n)
      if (kept && kept.stats === stats && kept.level === level) return kept.card
      const capacity = instanceCapacity(level, { id: n.id, kind: n.data.kind })
      const tag = instanceTag(level, n.id)
      const card = {
        ...n,
        data: { ...n.data, ...(capacity !== SPECS[n.data.kind].capacity ? { capacity } : {}), ...(tag ? { tag } : {}), ...(stats ? { stats } : {}) },
      }
      cardCache.set(n, { stats, level, card })
      return card
    })
    if (!multiRegion) return cards
    const PAD = 28
    const areas = regionChoices.flatMap((region): RegionAreaNode[] => {
      const inside = cards.filter((n) => !SPECS[n.data.kind].global && regionOf({ id: n.id, ...n.data }) === region)
      if (inside.length === 0) return []
      const left = Math.min(...inside.map((n) => n.position.x)) - PAD
      const top = Math.min(...inside.map((n) => n.position.y)) - PAD - 12
      const right = Math.max(...inside.map((n) => n.position.x + (n.measured?.width ?? 184))) + PAD
      const bottom = Math.max(...inside.map((n) => n.position.y + (n.measured?.height ?? 90))) + PAD
      const down = !!shownTick && !!level.regionOutages?.some((o) => o.region === region && shownTick.t >= o.from && shownTick.t < o.to)
      return [
        {
          id: `region-${region}`,
          type: 'region',
          position: { x: left, y: top },
          width: right - left,
          height: bottom - top,
          data: { region, down },
          zIndex: -1,
          selectable: false,
          draggable: false,
          connectable: false,
          focusable: false,
          deletable: false,
        },
      ]
    })
    return [...areas, ...cards]
  }, [nodes, shownTick, multiRegion, regionChoices, level, cardCache])
  // The links only need each piece's name, which a drag does not change.
  const labels = useMemo(() => new Map(arch.nodes.map((n) => [n.id, SPECS[n.kind].label])), [arch])
  const displayEdges = useMemo(() => {
    const labelOf = (id: string) => labels.get(id) ?? id
    const base = edges.map((e) => ({
      ...e,
      type: 'removable',
      ariaLabel: `Ligação de ${labelOf(e.source)} para ${labelOf(e.target)}`,
      label: policyLabel(policyOf(e)),
    }))
    if (!shownTick) return base
    const peak = Math.max(1, ...Object.values(shownTick.edges))
    return base.map((e) => {
      const rps = shownTick.edges[`${e.source}->${e.target}`] ?? 0
      const breaker = shownTick.breakers[`${e.source}->${e.target}`]
      // The dotted line already shows an open breaker; its words go to screen readers, so labels don't pile up.
      const state = breaker === 'open' ? ', circuit breaker aberto' : breaker === 'half-open' ? ', circuit breaker testando' : ''
      return {
        ...e,
        animated: rps > 0,
        ariaLabel: `${e.ariaLabel}${state}`,
        label: rps > 0 ? `${Math.round(rps)}/s` : undefined,
        className: breaker ? `edge--${breaker}` : undefined,
        style: { strokeWidth: 1.5 + 6 * (rps / peak), opacity: rps > 0 || breaker ? 1 : 0.35 },
      }
    })
  }, [labels, edges, shownTick])

  const visible = run ? run.ticks.slice(0, shown) : []
  const g = level.goals
  // Free mode has no goals: the sheet only shows what was measured.
  const free = !!play.free
  const measured = finished ? run.summary : undefined
  const saturated = tick && mostSaturated(tick)
  const perMillion = costPerMillion(cost, level)
  const selectNode = (id: string) => setNodes((ns) => ns.map((n) => ({ ...n, selected: n.id === id })))
  const goalsTitle = finished ? 'Resultado' : free ? 'Medidas' : 'Metas'
  // Once the phase is won, going on is the one primary action (the yellow "Próxima fase"); running again steps back.
  const advance = finished && run.summary.passed.all && !free && !!next
  // The glossary term open on the goals sheet, shown pinned to its bottom like on a piece's panel.
  const [sideTerm, setSideTerm] = useState<GlossaryEntry | null>(null)
  const sideTermId = useId()
  const sheetTerms = new Set<string>()
  const goalTerms = new Set<string>()
  // Each glossary term is linked once per `seen` set, in reading order: once in the result, the meters and the goals sheet.
  const rich = (text: string, seen: Set<string>): ReactNode[] =>
    splitTerms(text, seen).map((s, i) =>
      typeof s === 'string' ? (
        s
      ) : (
        <button
          key={i}
          type="button"
          className={`term${sideTerm?.id === s.entry.id ? ' is-open' : ''}`}
          aria-expanded={sideTerm?.id === s.entry.id}
          aria-controls={sideTermId}
          onClick={() => setSideTerm((t) => (t?.id === s.entry.id ? null : s.entry))}
        >
          {s.text}
        </button>
      ),
    )
  // Escape closes the right panel when it is the top layer (no menu, popover or other panel above it).
  useEffect(() => {
    if (!sideShown || menu) return
    const onKey = (e: KeyboardEvent) => {
      if (!escapeFor(e, sideRef.current)) return
      e.preventDefault()
      if (sideTerm) setSideTerm(null)
      else closeSide()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sideShown, menu, closeSide, sideTerm])

  return (
    <div className="app" data-company={play.company}>
      {yard && (
        <YardStrip
          input={{ briefRead, run: computing || running ? 'running' : finished ? (run.summary.passed.all ? 'passed' : 'failed') : 'none', next: yard }}
          goals={level.goals}
          passed={measured?.passed}
          onNext={next}
        />
      )}
      <main className={`stage${sideShown || codeChallenge || inspected || selectedLink ? ' has-side' : ''}`}>
        <div className="hud">
          <div className="phase">
            <p className="phase__where">{where}</p>
            <h1 className="phase__title">{level.title}</h1>
            {note}
            {play.shared && <p className="hint">Desenho de um link compartilhado: o que você mudar aqui não é salvo.</p>}
          </div>
          <div className="phase__actions">
            <button type="button" className="btn btn--ghost btn--small" aria-expanded={briefOpen} aria-controls="brief" onClick={() => setBriefOpen((o) => !o)}>
              Briefing
            </button>
            {phases && (
              <div
                className="popover-anchor"
                onKeyDown={phasesOpen ? onPhasesKey : undefined}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) setPhasesOpen(false)
                }}
              >
                <button
                  ref={phasesButton}
                  type="button"
                  className="btn btn--ghost btn--small"
                  aria-expanded={phasesOpen}
                  aria-controls="phases-list"
                  onClick={() => setPhasesOpen((o) => !o)}
                >
                  Fases
                </button>
                <div ref={phasesList} id="phases-list" className="popover" hidden={!phasesOpen}>
                  {phases}
                </div>
              </div>
            )}
            {traffic && (
              <button
                type="button"
                className="btn btn--ghost btn--small"
                aria-expanded={sideShown && side === 'traffic'}
                aria-controls="side"
                onClick={(e) => toggleSide('traffic', e.currentTarget)}
              >
                Tráfego
              </button>
            )}
            <button
              ref={goalsButton}
              type="button"
              className="btn btn--ghost btn--small"
              aria-expanded={sideShown && side === 'goals'}
              aria-controls="side"
              onClick={(e) => toggleSide('goals', e.currentTarget)}
            >
              {free ? 'Medidas' : 'Metas'}
            </button>
            {links}
          </div>
          <section id="brief" className="brief" aria-label={incident ? 'Incidente' : 'Briefing'} hidden={!briefOpen}>
            {incident && outage ? (
              <IncidentPanel
                incident={incident}
                level={level}
                start={play.start}
                outage={outage}
                state={incidentState}
                selected={selected.length === 1 ? { id: selected[0].id, name: capitalize(nodeName(arch, selected[0].id)) } : undefined}
                onHint={() => updateIncident({ ...incidentState, hints: Math.min(HINTS, incidentState.hints + 1) })}
                onDiagnose={(pieceId, causeId) => {
                  const right = diagnoses(incident, pieceId, causeId)
                  updateIncident(right ? { ...incidentState, diagnosed: true } : { ...incidentState, missed: true })
                  return right
                }}
              />
            ) : (
              <p>{level.briefing}</p>
            )}
            <details className="help">
              <summary>Como montar</summary>
              <p>
                Clique numa peça para pôr no desenho, ou no ⓘ para ler sobre ela. Arraste da bolinha direita de um componente até outro para ligar, ou selecione
                a peça e use Ligar a, no painel dela. Para remover, arraste a peça até a lixeira, use o × da peça ou ligação selecionada, ou o menu do clique
                direito (toque longo no celular). Ctrl+Z desfaz.
              </p>
            </details>
            <button type="button" className="levels__map" onClick={() => setBriefOpen(false)}>
              Recolher
            </button>
          </section>
        </div>

        <div
          ref={canvasRef}
          className="canvas"
          tabIndex={-1}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={cancelLongPress}
          onPointerCancel={cancelLongPress}
        >
          <EditorContext.Provider value={editor}>
            <ReactFlow
              // Region areas are inert (not selectable, draggable or deletable), so no handler ever sees one.
              nodes={displayNodes as ComponentNode[]}
              edges={displayEdges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChangeWhenEditable}
              onConnect={onConnect}
              onConnectEnd={onConnectEnd}
              onClickConnectStart={onClickConnectStart}
              onClickConnectEnd={onClickConnectEnd}
              autoPanOnNodeDrag={false}
              selectNodesOnDrag={false}
              // React Flow 13 lifts a selected link above the label layer, which would cover its × button.
              elevateEdgesOnSelect={false}
              isValidConnection={isValidConnection}
              nodesConnectable={editable}
              nodesDraggable={editable}
              deleteKeyCode={editable ? DELETE_KEYS : null}
              onBeforeDelete={onBeforeDelete}
              onNodeDragStart={onNodeDragStart}
              onNodeDrag={onNodeDrag}
              onNodeDragStop={onNodeDragStop}
              onNodeContextMenu={onNodeContextMenu}
              onEdgeContextMenu={onEdgeContextMenu}
              onMoveStart={closeMenuOnMove}
              onSelectionChange={onSelectionChange}
              onPaneClick={closeListInfo}
              fitView
              fitViewOptions={firstFitOptions}
              minZoom={0.2}
            >
              <Background variant={BackgroundVariant.Dots} gap={24} size={1.5} color="var(--grid)" />
              <Controls showInteractive={false} position="bottom-left" />
            </ReactFlow>
          </EditorContext.Provider>

          {editable && (
            <div ref={trashRef} className={`trash${dragging ? ' is-armed' : ''}${overTrash ? ' is-over' : ''}`} aria-hidden>
              <TrashIcon />
              <span>{overTrash ? 'Solte para remover' : 'Lixeira'}</span>
            </div>
          )}

          <div className="toast-slot" role="status" aria-live="polite">
            {notice && (
              <div className="toast toast--notice">
                <span>{notice}</span>
                <button type="button" onClick={() => setNotice(null)} aria-label="Fechar aviso">
                  Ok
                </button>
              </div>
            )}
            {toast && (
              <div className="toast">
                <span>{undoMessage(toast)}</span>
                <button type="button" onClick={undo} disabled={!editable}>
                  Desfazer
                </button>
              </div>
            )}
          </div>

          {menu && editable && (
            <ContextMenu
              x={menu.x}
              y={menu.y}
              label={'node' in menu.target ? 'Ações da peça' : 'Ações da ligação'}
              items={menuItems(menu.target)}
              onClose={closeMenu}
            />
          )}
        </div>

        {codeChallenge && (
          <CodePanel
            challenge={codeChallenge}
            route={endpointsOf(level).find((e) => e.class === codeChallenge.class)?.route ?? ''}
            picked={fixes[codeChallenge.id]}
            editable={editable}
            onPick={(optionId) => {
              clearRun()
              const next = { ...fixes, [codeChallenge.id]: optionId }
              setFixes(next)
              // Links the new code forbids go away, with the reason.
              const drawn = { ...toArchitecture(nodes, edges), fixes: next }
              const open = new Set(openEdges(drawn, level))
              const kept = edges.filter((_, i) => open.has(drawn.edges[i]))
              const gone = edges.length - kept.length
              if (gone === 0) return
              const kind = new Map(nodes.map((n) => [n.id, n.data.kind]))
              const e = edges.find((_, i) => !open.has(drawn.edges[i]))!
              const reason = lockedLink(level, next, kind.get(e.source)!, kind.get(e.target)!)
              setEdges(kept)
              setNotice(`${gone === 1 ? '1 ligação removida' : `${gone} ligações removidas`}: ${reason}`)
            }}
            onClose={() => setCodeId(null)}
          />
        )}
        {!codeChallenge && !inspected && selectedLink && (
          <LinkPanel
            from={SPECS[nodes.find((n) => n.id === selectedLink.source)!.data.kind].label}
            to={SPECS[nodes.find((n) => n.id === selectedLink.target)!.data.kind].label}
            fromKind={nodes.find((n) => n.id === selectedLink.source)!.data.kind}
            toKind={nodes.find((n) => n.id === selectedLink.target)!.data.kind}
            policy={policyOf(selectedLink)}
            state={tick ? (tick.breakers[`${selectedLink.source}->${selectedLink.target}`] ?? 'closed') : undefined}
            editable={editable}
            onChange={(policy) => {
              clearRun()
              setEdges((es) => es.map((e) => (e.id === selectedLink.id ? { ...e, data: { ...policy } } : e)))
            }}
            onClose={() => setEdges((es) => es.map((e) => (e.selected ? { ...e, selected: false } : e)))}
          />
        )}
        {!codeChallenge && inspected && (
          <Inspector
            kind={inspected}
            level={level}
            code={inspectedCode}
            fixes={fixes}
            onOpenCode={level.code ? setCodeId : undefined}
            onClose={closeInfo}
            focusOnOpen={listInfo !== null}
            sheet={listInfo ? { passed, onPlay: onPlayLevel } : undefined}
            onOpenSheet={selected.length === 1 ? (opener) => openInfo(selected[0].data.kind, opener, true) : undefined}
            escapeCloses={!menu}
            capacity={!listInfo && selected.length === 1 ? instanceCapacity(level, { id: selected[0].id, kind: selected[0].data.kind }) : undefined}
            tag={!listInfo && selected.length === 1 ? instanceTag(level, selected[0].id) : undefined}
            weight={
              !listInfo && selected.length === 1 && offers(selected[0], 'weight') && balancerOf(selected[0].id)
                ? {
                    value: selected[0].data.weight ?? DEFAULT_WEIGHT,
                    share: weightShare(selected[0].id),
                    editable,
                    onChange: (weight) => setSetting(selected[0].id, { weight }),
                  }
                : undefined
            }
            cache={
              !listInfo && selected.length === 1 && offers(selected[0], 'cacheTtl')
                ? {
                    ttl: selected[0].data.cacheTtl ?? DEFAULT_CACHE_TTL,
                    jitter: selected[0].data.jitter ?? false,
                    hitRate: (levelPieces(level).cache.serves.read ?? 0) * cacheTtlScale(selected[0].data.cacheTtl ?? DEFAULT_CACHE_TTL),
                    editable,
                    onChange: (change) => setSetting(selected[0].id, change),
                  }
                : undefined
            }
            dlq={
              !listInfo && selected.length === 1 && offers(selected[0], 'dlq')
                ? { value: selected[0].data.dlq ?? false, editable, onChange: (dlq) => setSetting(selected[0].id, { dlq }) }
                : undefined
            }
            links={
              !listInfo && selected.length === 1
                ? {
                    targets: nodes
                      .filter((n) => canConnect(arch, selected[0].id, n.id, level))
                      .map((n) => ({ id: n.id, label: capitalize(nodeName(arch, n.id)) })),
                    editable,
                    onLink: (target) => {
                      const fits = edgesRef.current.length < MAX_EDGES
                      onConnect({ source: selected[0].id, target, sourceHandle: null, targetHandle: null })
                      if (fits) setNotice(`Ligado a ${nodeName(arch, target)}.`)
                    },
                  }
                : undefined
            }
            balance={
              !listInfo && selected.length === 1 && SPECS[selected[0].data.kind].balances && (canSetBalance(level, fixes) || forcedBalance)
                ? {
                    value: balanceOf({ id: selected[0].id, ...selected[0].data }, level, fixes),
                    forced: forcedBalance,
                    editable,
                    onChange: (b) => {
                      clearRun()
                      setNodes((ns) => ns.map((n) => (n.id === selected[0].id ? { ...n, data: { ...n.data, balance: b } } : n)))
                    },
                  }
                : undefined
            }
            ttl={
              !listInfo && selected.length === 1 && SPECS[selected[0].data.kind].ttlCost
                ? {
                    value: selected[0].data.ttl ?? DEFAULT_TTL,
                    editable,
                    onChange: (ttl) => {
                      clearRun()
                      setNodes((ns) => ns.map((n) => (n.id === selected[0].id ? { ...n, data: { ...n.data, ttl } } : n)))
                    },
                  }
                : undefined
            }
            region={
              multiRegion && !listInfo && selected.length === 1 && !SPECS[selected[0].data.kind].global
                ? {
                    value: regionOf({ id: selected[0].id, ...selected[0].data }),
                    choices: regionChoices,
                    editable,
                    onChange: (r) => {
                      clearRun()
                      setNodes((ns) =>
                        ns.map((n) => {
                          if (n.id !== selected[0].id) return n
                          const { region: _old, ...rest } = n.data
                          // Each region keeps its own band of the canvas, so the areas never overlap.
                          const y = n.position.y + (bandOf(r) - bandOf(regionOf({ id: n.id, ...n.data }))) * REGION_BAND
                          return { ...n, position: { ...n.position, y }, data: r === HOME_REGION ? rest : { ...rest, region: r } }
                        }),
                      )
                    },
                  }
                : undefined
            }
          >
            {/* A piece picked on the canvas also shows how it did in the run on screen. */}
            {!listInfo && selected.length === 1 && run && shown > 0 && (
              <NodeRunStats ticks={run.ticks} nodeId={selected[0].id} kind={selected[0].data.kind} shown={shown} />
            )}
          </Inspector>
        )}
        {side && (
          <aside ref={sideRef} id="side" className="inspector side" aria-labelledby="side-title" hidden={!sideShown}>
            <header className="code-panel__head">
              <h2 id="side-title" ref={sideTitle} tabIndex={-1}>
                {side === 'traffic' ? 'Tráfego' : goalsTitle}
              </h2>
              <button type="button" className="inspector__close" onClick={closeSide} aria-label="Fechar painel" title="Fechar (Esc)">
                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden>
                  <path d="M3 3l10 10M13 3L3 13" />
                </svg>
              </button>
            </header>
            {side === 'traffic' ? (
              traffic
            ) : (
              <>
                {finished && (
                  <Result
                    summary={run.summary}
                    ticks={run.ticks}
                    arch={arch}
                    level={level}
                    free={!!play.free}
                    share={play.share}
                    sheet={play.linkable ? play.sheet : undefined}
                    shareQuery={() => encodeShare(level.id, { nodes, edges, fixes })}
                    xpGained={gain}
                    stars={incidentResult}
                    onSeek={(t) => {
                      setPlaying(false)
                      setShown(t + 1)
                    }}
                    onConcept={openInfo}
                    rich={rich}
                    next={next}
                  />
                )}

                {tick && <p className="meters__when">{finished ? `No segundo ${shown - 1} de ${run.ticks.length}` : `Agora, segundo ${shown - 1}`}</p>}
                <div className="meters">
                  <Meter
                    name="Tráfego"
                    value={tick ? `${count(tick.rps)} req/s` : '—'}
                    sub={tick && tick.botRps > 0 ? `mais ${count(tick.botRps)} req/s de um bot` : undefined}
                  >
                    {saturated && (
                      <button className="meter__link" onClick={() => selectNode(saturated)}>
                        Mais carregado: {SPECS[nodes.find((n) => n.id === saturated)!.data.kind].label} {Math.round(tick!.nodes[saturated].utilization * 100)}%
                      </button>
                    )}
                  </Meter>
                  <Meter
                    name={rich('Disponibilidade', sheetTerms)}
                    value={tick ? pct(tick.rps ? tick.served / tick.rps : 1) : '—'}
                    bad={!!tick && tick.rps > 0 && tick.served / tick.rps < g.minAvailability}
                    sub={tick && lostByReason(tick.failed, '/s') && `Perdendo ${lostByReason(tick.failed, '/s')}`}
                  >
                    <Sparkline
                      label="Disponibilidade por segundo"
                      values={visible.map((t) => (t.rps ? t.served / t.rps : 1))}
                      length={level.durationS}
                      goal={g.minAvailability}
                      min={0.8}
                      max={1}
                    />
                  </Meter>
                  <Meter
                    name={rich('Latência p99', sheetTerms)}
                    value={tick ? ms(tick.p99Ms) : '—'}
                    bad={!!tick && tick.p99Ms > g.maxP99Ms}
                    sub={tick && rich(`p50 ${ms(tick.p50Ms)}, p95 ${ms(tick.p95Ms)}`, sheetTerms)}
                  >
                    <Sparkline label="p99 por segundo" values={visible.map((t) => t.p99Ms)} length={level.durationS} goal={g.maxP99Ms} max={g.maxP99Ms * 2} />
                  </Meter>
                </div>

                {finished && (
                  <label className="scrub">
                    <span>
                      Rever o momento {shown - 1}s de {run.ticks.length}s
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={run.ticks.length}
                      value={shown}
                      onChange={(e) => {
                        // Scrubbing back must not resume playback from there.
                        setPlaying(false)
                        setShown(Number(e.target.value))
                      }}
                    />
                  </label>
                )}
                <table className="sheet">
                  <caption>
                    <span className="sheet__n">{play.sheet}</span>
                    <span className="sheet__title">{level.title}</span>
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Meta</th>
                      {!free && <th scope="col">Exigido</th>}
                      <th scope="col">{finished ? 'Na rodada inteira' : 'Medido'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <GoalRow
                      name={rich('Disponibilidade', goalTerms)}
                      required={free ? undefined : `≥ ${pct(g.minAvailability)}`}
                      value={measured && pct(measured.availability)}
                      ok={free ? undefined : measured?.passed.availability}
                    />
                    <GoalRow
                      name={rich('Latência p99', goalTerms)}
                      required={free ? undefined : `≤ ${ms(g.maxP99Ms)}`}
                      value={measured && ms(measured.p99Ms)}
                      ok={free ? undefined : measured?.passed.p99}
                    />
                    <GoalRow name="Custo mensal" required={free ? undefined : `≤ $${g.maxCost}`} value={`$${cost}`} ok={free ? undefined : cost <= g.maxCost} />
                    {g.maxStaleReads !== undefined && (
                      <GoalRow
                        name="Leituras desatualizadas"
                        required={`≤ ${pct(g.maxStaleReads)}`}
                        value={measured && pct(measured.staleReadRate)}
                        ok={measured?.passed.stale}
                      />
                    )}
                    {g.maxDuplicates !== undefined && (
                      <GoalRow
                        name="Transferências duplicadas"
                        required={`≤ ${pct(g.maxDuplicates)}`}
                        value={measured && pct(measured.duplicateRate)}
                        ok={measured?.passed.duplicates}
                      />
                    )}
                    <tr>
                      <th scope="row">Custo por 1 mi de req.</th>
                      {!free && <td>—</td>}
                      <td className="sheet__info">{perMillion === undefined ? '—' : money(perMillion)}</td>
                    </tr>
                  </tbody>
                </table>
                <div id={sideTermId} className="definition" role="region" aria-live="polite" aria-label="Definição">
                  {sideTerm && (
                    <>
                      <p>
                        <dfn>{sideTerm.term}</dfn> {sideTerm.definition}
                      </p>
                      <button type="button" className="definition__close" onClick={() => setSideTerm(null)} aria-label="Fechar definição">
                        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden>
                          <path d="M3 3l10 10M13 3L3 13" />
                        </svg>
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </aside>
        )}

        {/* Always on the page, so screen readers announce the verdict when it arrives. */}
        <p className="sr-only" role="status" aria-live="polite">
          {finished ? verdictOf(free, run.summary.passed) : ''}
        </p>
      </main>

      <footer className="dock">
        <h2 className="dock__label" id="parts-title">
          Peças
        </h2>
        <ul className="dock__parts" aria-labelledby="parts-title">
          {/* Only what you can use; the pieces of later companies are just counted. */}
          {play.pieces
            .filter((kind) => play.unlock(kind).unlocked)
            .map((kind) => {
              const unlock = play.unlock(kind)
              const detail = !unlock.unlocked
                ? unlock.by
                  ? `Bloqueada até a empresa ${COMPANIES.indexOf(unlock.by) + 1}, ${unlock.by.name}.`
                  : 'Bloqueada. Chega numa próxima empresa.'
                : `${SPECS[kind].capacity.toLocaleString('pt-BR')} req/s, ${priceLabel(SPECS[kind])}${atMax(kind) ? `, já no desenho: ${SPECS[kind].maxCount === 1 ? 'só cabe um' : `até ${SPECS[kind].maxCount}`}` : ''}.`
              return (
                <li key={kind} className={`dock__part${unlock.unlocked ? '' : ' is-locked'}`}>
                  <button
                    className="part"
                    onClick={() => addComponent(kind)}
                    disabled={!editable || !unlock.unlocked || atMax(kind)}
                    title={`${detail} ${SPECS[kind].description}`}
                  >
                    <KindIcon kind={kind} size={18} />
                    <span className="part__name">{SPECS[kind].label}</span>
                    {unlock.unlocked ? <span className="part__spec">{SPECS[kind].costPerMillion ? 'por uso' : `$${SPECS[kind].cost}`}</span> : <LockIcon />}
                    <span className="sr-only">{detail}</span>
                  </button>
                  <button
                    type="button"
                    className={`part__info${listInfo?.kind === kind ? ' is-open' : ''}`}
                    aria-label={`Sobre ${SPECS[kind].label}`}
                    aria-pressed={listInfo?.kind === kind}
                    title={`Sobre ${SPECS[kind].label}`}
                    onClick={(e) => (listInfo?.kind === kind ? closeInfo() : openInfo(kind, e.currentTarget))}
                  >
                    <InfoIcon />
                  </button>
                </li>
              )
            })}
          {play.pieces.some((k) => !play.unlock(k).unlocked) && (
            <li className="dock__later">
              {((n) => `+${n} ${n === 1 ? 'peça chega' : 'peças chegam'} nas próximas empresas`)(play.pieces.filter((k) => !play.unlock(k).unlocked).length)}
            </li>
          )}
        </ul>
        {play.free?.blocked && (
          <p className="hint dock__blocked" role="status">
            Para rodar, corrija o tráfego: {play.free.blocked}
          </p>
        )}
        <div className="dock__actions">
          {/* Apart from the primary action: it wipes the design (Desfazer brings it back). */}
          <button className="btn btn--ghost btn--small dock__reset" onClick={reset} disabled={running || computing}>
            {play.free ? 'Recomeçar desenho' : 'Recomeçar fase'}
          </button>
          <button
            className={`btn ${advance ? 'btn--ghost' : 'btn--primary'} run`}
            onClick={start}
            disabled={running || computing || !!play.free?.blocked || !diagnosed}
            aria-busy={running || computing}
            title={diagnosed ? undefined : 'Faça o diagnóstico antes de mexer no desenho.'}
          >
            {computing ? 'Simulando…' : running ? `Simulando ${shown}s de ${level.durationS}s` : run ? 'Rodar de novo' : 'Rodar simulação'}
          </button>
        </div>
      </footer>
    </div>
  )
}

function InfoIcon() {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden>
      <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10 9v5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="10" cy="6.2" r="1.1" fill="currentColor" />
    </svg>
  )
}

function TrashIcon() {
  return (
    <svg className="trash__icon" width="22" height="22" viewBox="0 0 24 24" aria-hidden>
      <path
        d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function Meter({
  name,
  value,
  bad,
  sub,
  children,
}: {
  name: ReactNode
  value: string
  bad?: boolean
  /** A smaller line under the value. */
  sub?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className={`meter${bad ? ' is-bad' : ''}`}>
      <span className="meter__name">{name}</span>
      <span className="meter__value">{value}</span>
      {sub && <span className="meter__sub">{sub}</span>}
      {children}
    </div>
  )
}

const BOTTLENECK_TEXT: Record<Bottleneck['reason'], (neck: Bottleneck) => string> = {
  drops: ({ lost }) => `Descartou ${count(lost)} requisições por excesso de carga.`,
  down: ({ lost }) => `Ficou fora do ar sem outra peça para assumir, e ${count(lost)} requisições se perderam.`,
  flaky: ({ lost }) => `Falhou ${count(lost)} requisições ao acaso, sem relação com a carga: um defeito, não falta de capacidade.`,
  limited: ({ lost }) => `Recusou ${count(lost)} requisições de usuários com 429: o que está atrás dele não aguentava mais.`,
  busiest: ({ peak = 0 }) =>
    `Nada se perdeu. Foi a peça mais perto do limite, com ${Math.round(peak * 100)}% de utilização no pico: se o tráfego subir, é ela que começa a descartar.`,
}

function Result({
  summary,
  ticks,
  arch,
  level,
  free,
  share,
  sheet,
  shareQuery,
  xpGained,
  stars: starsOverride,
  onSeek,
  onConcept,
  rich,
  next,
}: {
  summary: RunSummary
  ticks: TickResult[]
  arch: Architecture
  level: Level
  /** Free mode: nothing to pass, so no verdict, stars or XP. */
  free: boolean
  /** Builds the text to copy for a passing run (the daily challenge). */
  share?: Play['share']
  /** Caption of the goals sheet when the phase can be shared as image and link. */
  sheet?: string
  /** Query string that reopens this phase with the drawing on screen. */
  shareQuery: () => string
  /** XP this run added to the saved result. */
  xpGained: number
  /** Stars of a passing run when something else decides them (an incident's hints and diagnosis). */
  stars?: number
  /** Shows the given second on the canvas. */
  onSeek: (t: number) => void
  onConcept: (kind: Kind, opener: HTMLElement) => void
  /** Links the glossary terms in a text to their definitions on the sheet. */
  rich: (text: string, seen: Set<string>) => ReactNode[]
  /** Opens the next phase, offered once this one is won. */
  next?: () => void
}) {
  const events = useMemo(() => timeline(arch, ticks), [arch, ticks])
  const neck = useMemo(() => bottleneck(arch, ticks), [arch, ticks])
  const tips = useMemo(() => hints(summary, ticks, arch, level), [summary, ticks, arch, level])
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null)
  const [shareNote, setShareNote] = useState<string | null>(null)
  const won = summary.passed.all && !free
  const stars = won ? (starsOverride ?? resultOf(summary, level).stars) : 0
  const gaps = starGaps(summary, level)
  const seen = new Set<string>()
  return (
    <section className={`result ${free ? 'result--free' : won ? 'result--pass' : 'result--fail'}`}>
      <h2>{starsOverride !== undefined && won ? 'Incidente resolvido. A correção cumpre todas as metas.' : verdictOf(free, summary.passed)}</h2>
      {won && (
        <div className="stars-line">
          <Stars count={stars} />
          {xpGained > 0 && <span className="stars-line__xp">+{xpGained} XP</span>}
          {next && (
            <button type="button" className="btn btn--primary btn--small" onClick={next}>
              Próxima fase
            </button>
          )}
          {share && (
            <button
              type="button"
              className="btn btn--ghost btn--small"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(share(stars, summary.cost, summary.p99Ms))
                  setCopied('ok')
                } catch {
                  setCopied('fail')
                }
              }}
            >
              {copied === 'ok' ? 'Copiado' : 'Copiar resultado'}
            </button>
          )}
          {sheet && (
            <button
              type="button"
              className="btn btn--ghost btn--small"
              onClick={async () => {
                const url = `${location.origin}${location.pathname}${shareQuery()}`
                const g = level.goals
                const image = await drawShareCard({
                  sheet,
                  title: level.title,
                  stars,
                  rows: [
                    { label: 'Disponibilidade', value: pct(summary.availability), goal: `meta: ${pct(g.minAvailability)}` },
                    { label: 'Latência p99', value: ms(summary.p99Ms), goal: `meta: até ${ms(g.maxP99Ms)}` },
                    { label: 'Custo por mês', value: money(summary.cost), goal: `meta: até ${money(g.maxCost)}` },
                  ],
                }).catch(() => null)
                if (!image) return setShareNote('Não deu para gerar a imagem.')
                const file = new File([image], `gargalo-${level.id}.png`, { type: 'image/png' })
                const text = `gargalo, ${sheet.toLowerCase()}: ${level.title} ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`
                if (navigator.canShare?.({ files: [file] })) {
                  try {
                    await navigator.share({ files: [file], text, url })
                    setShareNote(null)
                  } catch (e) {
                    // The player closing the share sheet is not an error.
                    if (!(e instanceof DOMException && e.name === 'AbortError')) setShareNote('Não deu para compartilhar.')
                  }
                  return
                }
                const a = document.createElement('a')
                a.href = URL.createObjectURL(file)
                a.download = file.name
                a.click()
                URL.revokeObjectURL(a.href)
                try {
                  await navigator.clipboard.writeText(url)
                  setShareNote('Imagem baixada e link copiado.')
                } catch {
                  setShareNote(`Imagem baixada. Seu navegador bloqueou a cópia; o link é ${url}`)
                }
              }}
            >
              Compartilhar
            </button>
          )}
          {shareNote && (
            <p className="hint" role="status">
              {shareNote}
            </p>
          )}
          {copied === 'fail' && <p className="hint">Não deu para copiar. Seu navegador bloqueou a área de transferência.</p>}
          {starsOverride === undefined && !gaps.thrifty.earned && (
            <p className="hint">
              Gaste até {THRIFTY_PCT}% do orçamento ({money(gaps.thrifty.limit)}) para ganhar mais uma estrela.
            </p>
          )}
          {starsOverride === undefined && !gaps.fast.earned && (
            <p className="hint">{rich(`Deixe o p99 até ${FAST_PCT}% da meta (${ms(gaps.fast.limit)}) para ganhar mais uma estrela.`, seen)}</p>
          )}
        </div>
      )}
      {neck && (
        <p className="debrief__neck">
          Gargalo principal: <strong>{SPECS[neck.kind].label}</strong>. {rich(BOTTLENECK_TEXT[neck.reason](neck), seen)}{' '}
          <button className="meter__link" onClick={(e) => onConcept(neck.kind, e.currentTarget)} aria-label={`Como funciona: ${SPECS[neck.kind].label}`}>
            Como funciona
          </button>
        </p>
      )}
      {lostByReason(summary.failed)?.includes(', ') && <p className="hint">Requisições perdidas na rodada: {lostByReason(summary.failed)}.</p>}
      {tips.map((h) => (
        <p key={h} className="hint">
          {rich(h, seen)}
        </p>
      ))}
      {won &&
        ALTERNATIVES[level.id]?.map((text) => (
          <p key={text} className="hint">
            <strong>Outro caminho:</strong> {text}
          </p>
        ))}
      {events.length > 0 && (
        <details className="debrief">
          <summary>O que aconteceu na rodada ({events.length})</summary>
          <ol>
            {events.map((e) => (
              <li key={`${e.t}-${e.text}`} className={`debrief__event is-${e.tone}`}>
                <button className="debrief__t" onClick={() => onSeek(e.t)} aria-label={`Rever o momento ${e.t}s`}>
                  {e.t}s
                </button>
                <span>{e.text}</span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  )
}
