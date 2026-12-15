import { describe, expect, it } from 'vitest'
import { goalMarks, yardSteps } from './yard'

describe('yardSteps', () => {
  it('starts on the brief, with the next phase closed', () => {
    expect(yardSteps({ briefRead: false, run: 'none', next: 'locked' })).toEqual({
      briefing: 'now',
      build: 'todo',
      run: 'todo',
      goals: 'todo',
      next: 'lock',
    })
  })

  it('moves to building once the brief is read', () => {
    expect(yardSteps({ briefRead: true, run: 'none', next: 'locked' })).toMatchObject({ briefing: 'done', build: 'now', run: 'todo' })
  })

  it('is on running while the simulation runs, brief read or not', () => {
    expect(yardSteps({ briefRead: false, run: 'running', next: 'locked' })).toMatchObject({ briefing: 'done', build: 'done', run: 'now', goals: 'todo' })
  })

  it('sends the player back to building when a goal fails', () => {
    expect(yardSteps({ briefRead: true, run: 'failed', next: 'locked' })).toEqual({
      briefing: 'done',
      build: 'now',
      run: 'fail',
      goals: 'fail',
      next: 'lock',
    })
  })

  it('points at the next phase once every goal passes', () => {
    expect(yardSteps({ briefRead: true, run: 'passed', next: 'open' })).toEqual({
      briefing: 'done',
      build: 'done',
      run: 'done',
      goals: 'done',
      next: 'now',
    })
  })

  it('keeps a next phase opened by an earlier win reachable without marking it', () => {
    expect(yardSteps({ briefRead: true, run: 'none', next: 'open' }).next).toBe('todo')
  })

  it('has no next step after the last phase', () => {
    expect(yardSteps({ briefRead: true, run: 'passed', next: 'none' }).next).toBeNull()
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
})
