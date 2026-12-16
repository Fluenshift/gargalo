import { describe, expect, it } from 'vitest'
import type { Architecture } from './sim/model'
import { goalMarks, usersConnected, yardSteps } from './yard'

describe('yardSteps', () => {
  it('starts on the brief, with the next phase closed', () => {
    expect(yardSteps({ connected: true, briefRead: false, run: 'none', next: 'locked' })).toEqual({
      briefing: 'now',
      build: 'todo',
      run: 'todo',
      goals: 'todo',
      next: 'lock',
    })
  })

  it('moves to building once the brief is read', () => {
    expect(yardSteps({ connected: true, briefRead: true, run: 'none', next: 'locked' })).toMatchObject({ briefing: 'done', build: 'now', run: 'todo' })
  })

  it('is on running while the simulation runs, brief read or not', () => {
    expect(yardSteps({ connected: true, briefRead: false, run: 'running', next: 'locked' })).toMatchObject({
      briefing: 'done',
      build: 'done',
      run: 'now',
      goals: 'todo',
    })
  })

  it('sends the player back to building when a goal fails', () => {
    expect(yardSteps({ connected: true, briefRead: true, run: 'failed', next: 'locked' })).toEqual({
      briefing: 'done',
      build: 'now',
      run: 'fail',
      goals: 'fail',
      next: 'lock',
    })
  })

  it('points at the next phase once every goal passes', () => {
    expect(yardSteps({ connected: true, briefRead: true, run: 'passed', next: 'open' })).toEqual({
      briefing: 'done',
      build: 'done',
      run: 'done',
      goals: 'done',
      next: 'now',
    })
  })

  it('keeps a next phase opened by an earlier win reachable without marking it', () => {
    expect(yardSteps({ connected: true, briefRead: true, run: 'none', next: 'open' }).next).toBe('todo')
  })

  it('has no next step after the last phase', () => {
    expect(yardSteps({ connected: true, briefRead: true, run: 'passed', next: 'none' }).next).toBeNull()
  })
})

describe('goalMarks', () => {
  const passed = { availability: false, p99: true, cost: true, stale: false, duplicates: true, all: false }

  it('lists the three goals every level has', () => {
    expect(goalMarks({}, passed)).toEqual([
      { name: 'disponibilidade', ok: false },
      { name: 'latência p99', ok: true },
      { name: 'custo', ok: true },
    ])
  })

  it('adds the goals only some levels set', () => {
    expect(goalMarks({ maxStaleReads: 0.01, maxDuplicates: 0 }, passed).slice(3)).toEqual([
      { name: 'leituras desatualizadas', ok: false },
      { name: 'transferências duplicadas', ok: true },
    ])
  })

  it('does not mark building done while nothing is linked', () => {
    expect(yardSteps({ connected: false, briefRead: true, run: 'running', next: 'locked' }).build).toBe('now')
  })
})

describe('usersConnected', () => {
  const nodes = [
    { id: 'u', kind: 'client' },
    { id: 's', kind: 'server' },
  ] as Architecture['nodes']
  it('needs a link leaving the users', () => {
    expect(usersConnected({ nodes, edges: [] })).toBe(false)
    expect(usersConnected({ nodes, edges: [{ source: 'u', target: 's' }] })).toBe(true)
  })
})
