// The yard strip over a career phase (#183): which step of the phase the player is on.
import type { RunSummary } from './sim/engine'
import { SPECS } from './sim/model'
import type { Architecture, Goals } from './sim/model'

export type StepState = 'done' | 'now' | 'fail' | 'todo' | 'lock'

export interface YardInput {
  /** The brief was put away or the drawing changed since the phase opened. */
  briefRead: boolean
  /** At least one link leaves the users: until then there is nothing built to run. */
  connected: boolean
  run: 'none' | 'running' | 'passed' | 'failed'
  /** The phase after this one: none (last of the game), still locked, or open. */
  next: 'none' | 'locked' | 'open'
}

/** Each step's state. Only one step is `now`, the one the player should do next; `next` is null when there is no next phase. */
export function yardSteps({ briefRead, connected, run, next }: YardInput) {
  const read = briefRead || run !== 'none'
  return {
    briefing: read ? 'done' : 'now',
    build: connected && (run === 'running' || run === 'passed') ? 'done' : read ? 'now' : 'todo',
    run: run === 'running' ? 'now' : run === 'passed' ? 'done' : run === 'failed' ? 'fail' : 'todo',
    goals: run === 'passed' ? 'done' : run === 'failed' ? 'fail' : 'todo',
    next: next === 'none' ? null : next === 'locked' ? 'lock' : run === 'passed' ? 'now' : 'todo',
  } satisfies Record<string, StepState | null>
}

/** Each goal of the level and whether the run met it, in the goals sheet's order. */
export function goalMarks(goals: Pick<Goals, 'maxStaleReads' | 'maxDuplicates'>, passed: RunSummary['passed']) {
  return [
    { name: 'disponibilidade', ok: passed.availability },
    { name: 'latência p99', ok: passed.p99 },
    { name: 'custo', ok: passed.cost },
    ...(goals.maxStaleReads !== undefined ? [{ name: 'leituras desatualizadas', ok: passed.stale }] : []),
    ...(goals.maxDuplicates !== undefined ? [{ name: 'transferências duplicadas', ok: passed.duplicates }] : []),
  ]
}

/** True when a link leaves the users toward some piece. */
export function usersConnected({ nodes, edges }: Architecture): boolean {
  const entries = new Set(nodes.filter((n) => SPECS[n.kind].entry).map((n) => n.id))
  return edges.some((e) => entries.has(e.source))
}
