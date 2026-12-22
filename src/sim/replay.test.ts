import { describe, expect, it } from 'vitest'
import { INCIDENTS } from '../incidents'
import { incidentPlay } from '../play'
import { runLevel } from './engine'
import { replay, shows } from './replay'
import type { Reason } from './replay'

describe.each(INCIDENTS)('replay of the outage in $id', (incident) => {
  const play = incidentPlay(incident)
  const { ticks, summary } = runLevel(play.start, play.level, incident.incident.seed)
  const r = replay(play.start, ticks)

  it('has one frame per second, the same ones the run produced', () => {
    expect(r.seconds).toBe(ticks.length)
    for (const row of r.rows) expect(row.utilization).toHaveLength(ticks.length)
    // Availability rebuilt from the frames is the run's.
    const total = ticks.reduce((s, t) => s + t.rps, 0)
    const served = r.availability.reduce((s, a, i) => s + a * ticks[i].rps, 0)
    expect(total === 0 ? 1 : served / total).toBeCloseTo(summary.availability, 9)
  })

  it('points at the first piece to show its sign, in the second it did', () => {
    if (!r.first) return
    const { id, t, reason } = r.first
    expect(shows(reason, ticks[t].nodes[id])).toBe(true)
    // Nothing showed it before that second, and no stronger sign came at any time.
    for (const tick of ticks.slice(0, t)) for (const s of Object.values(tick.nodes)) expect(shows(reason, s)).toBe(false)
    const stronger: Reason[] = reason === 'busy' ? ['drops', 'down'] : reason === 'down' ? ['drops'] : []
    for (const tick of ticks) for (const s of Object.values(tick.nodes)) for (const other of stronger) expect(shows(other, s)).toBe(false)
  })
})

it('finds a first piece in every incident', () => {
  const found = INCIDENTS.filter((i) => {
    const p = incidentPlay(i)
    return replay(p.start, runLevel(p.start, p.level, i.incident.seed).ticks).first
  })
  expect(found).toHaveLength(INCIDENTS.length)
})
