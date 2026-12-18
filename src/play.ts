import { ALL_SETTINGS, pieceUnlock, settingsAt, startArchitecture } from './career'
import type { Stage } from './career'
import { shareText } from './daily'
import type { Daily } from './daily'
import { startOf } from './freeMode'
import type { FreeSystem, SavedDesign } from './freeMode'
import type { IncidentLevel } from './incidents'
import type { parseDesign } from './savedDesign'
import type { Architecture, Incident, Kind, Level, Setting } from './sim/model'

export const PALETTE: Kind[] = [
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

/** What the board needs to play a level: a career stage or the daily challenge. */
export interface Play {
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
  /** Every piece is open on purpose (#284): the board says so, since the career unlocks them one company at a time. */
  allOpen?: boolean
  /** Career only: the opening phase (its help opens, with the first click) or a later one (the brief says it starts empty). */
  opening?: 'first' | 'empty'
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

export function careerPlay(stage: Stage, shared?: Play['shared']): Play {
  const start = startArchitecture(stage)
  return {
    shared,
    linkable: true,
    opening: stage.number > 1 ? (start.nodes.length === 1 ? 'empty' : undefined) : stage.companyIndex === 0 ? 'first' : undefined,
    company: stage.company.id,
    level: stage.level,
    start,
    pieces: PALETTE,
    unlock: (kind) => pieceUnlock(kind, stage.companyIndex),
    settings: settingsAt(stage.level.id),
    sheet: `Folha ${stage.number}/${stage.company.levels.length + 1}`,
  }
}

export function dailyPlay(daily: Daily): Play {
  const { incident } = daily.level
  return {
    level: daily.level,
    // An incident day starts from the broken system, with every piece at hand to fix it.
    start: incident ? daily.level.start! : { nodes: [{ id: 'client', kind: 'client' }], edges: [] },
    pieces: incident ? PALETTE : PALETTE.filter((k) => DAILY_PIECES.includes(k)),
    unlock: () => ({ unlocked: true }),
    allOpen: true,
    settings: [],
    incident,
    sheet: daily.date.split('-').reverse().join('/'),
    share: (stars, cost, p99Ms) => shareText(daily, stars, cost, p99Ms),
  }
}

export function incidentPlay(level: IncidentLevel): Play {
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

export function freePlay(system: FreeSystem, level: Level, blocked?: string, onDesign: (design: unknown) => void = () => {}): Play {
  return {
    level,
    start: startOf(system),
    pieces: [...PALETTE, 'payment'],
    unlock: () => ({ unlocked: true }),
    allOpen: true,
    settings: ALL_SETTINGS,
    sheet: 'Modo livre',
    free: { design: system.design, onDesign, blocked },
  }
}
