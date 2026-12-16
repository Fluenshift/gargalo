import { describe, expect, it } from 'vitest'
import { FRESH_INCIDENT, HINTS, INCIDENTS, INCIDENT_FIXES, diagnoses, findIncident, incidentStars, loadIncidentState, symptomTick } from './incidents'
import { COMPANIES, incidentUnlock, phasesUntil } from './career'
import { runLevel } from './sim/engine'
import { canConnect } from './sim/model'
import type { Architecture } from './sim/model'

/** Whether the board would draw every link of `a`, one after the other. */
function drawable(a: Architecture): boolean {
  const drawn: Architecture = { nodes: a.nodes, edges: [] }
  return a.edges.every((e) => {
    if (!canConnect(drawn, e.source, e.target)) return false
    drawn.edges.push(e)
    return true
  })
}

describe('incidents', () => {
  it('each names culprits on its drawing and the right cause among a short list', () => {
    for (const l of INCIDENTS) {
      const ids = new Set(l.start!.nodes.map((n) => n.id))
      for (const c of l.incident.culprits) expect(ids.has(c), `${l.id}: ${c}`).toBe(true)
      const causes = l.incident.causes.map((c) => c.id)
      expect(causes, l.id).toContain(l.incident.cause)
      expect(new Set(causes).size, l.id).toBe(causes.length)
      expect(causes.length, l.id).toBeGreaterThanOrEqual(3)
      expect(causes.length, l.id).toBeLessThanOrEqual(4)
      expect(findIncident(l.id)).toBe(l)
    }
    expect(findIncident('nao-existe')).toBeUndefined()
  })

  it('draws only what the board would draw, broken and fixed', () => {
    for (const l of INCIDENTS) {
      expect(drawable(l.start!), l.id).toBe(true)
      expect(drawable(INCIDENT_FIXES[l.id]), `${l.id} fixed`).toBe(true)
    }
  })

  for (const l of INCIDENTS) {
    it(`${l.id}: arrives broken and its fix meets the goals, on every seed`, () => {
      for (let seed = 1; seed <= 20; seed++) {
        expect(runLevel(l.start!, l, seed).summary.passed.all, `broken, seed ${seed}`).toBe(false)
        expect(runLevel(INCIDENT_FIXES[l.id], l, seed).summary.passed.all, `fixed, seed ${seed}`).toBe(true)
      }
    })
  }
})

describe('diagnosis and stars', () => {
  const [catalogo, , metade] = INCIDENTS

  it('takes any culprit with the right cause, and nothing else', () => {
    expect(diagnoses(catalogo.incident, 'replica-1', 'replica-fora')).toBe(true)
    expect(diagnoses(catalogo.incident, 'replica-2', 'replica-fora')).toBe(false)
    expect(diagnoses(catalogo.incident, 'replica-1', 'pico')).toBe(false)
    // A whole region is down: any piece running there names it.
    for (const id of ['lb-us', 'server-us-2', 'cache-us']) expect(diagnoses(metade.incident, id, 'regiao-fora'), id).toBe(true)
    expect(diagnoses(metade.incident, 'lb', 'regiao-fora')).toBe(false)
  })

  it('gives three stars, one less per hint and for a missed diagnosis, and at least one once solved', () => {
    expect(incidentStars(false, FRESH_INCIDENT)).toBe(0)
    expect(incidentStars(true, FRESH_INCIDENT)).toBe(3)
    expect(incidentStars(true, { hints: 1, missed: false })).toBe(2)
    expect(incidentStars(true, { hints: 0, missed: true })).toBe(2)
    expect(incidentStars(true, { hints: HINTS, missed: true })).toBe(1)
  })

  it('reads a saved state and starts over on anything malformed', () => {
    expect(loadIncidentState(JSON.stringify({ hints: 2, missed: true, diagnosed: true }))).toEqual({ hints: 2, missed: true, diagnosed: true })
    expect(loadIncidentState(JSON.stringify({ hints: 9, missed: 'yes' }))).toEqual(FRESH_INCIDENT)
    expect(loadIncidentState(null)).toEqual(FRESH_INCIDENT)
    expect(loadIncidentState('{')).toEqual(FRESH_INCIDENT)
    expect(loadIncidentState('3')).toEqual(FRESH_INCIDENT)
  })
})

describe('incident unlock (#267)', () => {
  const [catalog, viral] = [findIncident('incidente-catalogo-lento')!, findIncident('incidente-produto-viral')!]
  it('stays locked until the career opens the company that introduces its pieces', () => {
    expect(incidentUnlock(catalog, [])).toEqual({ unlocked: false, by: COMPANIES[1] })
    expect(incidentUnlock(catalog, [COMPANIES[0].boss.id])).toEqual({ unlocked: true })
  })
  it('names the company that introduces the last piece', () => {
    const by = incidentUnlock(findIncident('incidente-metade-fora')!, [])
    expect(by.unlocked).toBe(false)
    expect(viral && incidentUnlock(viral, [COMPANIES[0].boss.id, COMPANIES[1].boss.id])).toEqual({ unlocked: true })
  })
  it('counts the levels left before the company that introduces the pieces', () => {
    const first = [...COMPANIES[0].levels, COMPANIES[0].boss]
    expect(phasesUntil(COMPANIES[0], [])).toBe(0)
    expect(phasesUntil(COMPANIES[1], [])).toBe(first.length)
    expect(phasesUntil(COMPANIES[1], [first[0].id])).toBe(first.length - 1)
    expect(
      phasesUntil(
        COMPANIES[1],
        first.map((l) => l.id),
      ),
    ).toBe(0)
  })
  it('every piece an incident uses is introduced by some company', () => {
    for (const l of INCIDENTS)
      for (const n of l.start!.nodes) expect(n.kind === 'client' || COMPANIES.some((c) => c.unlocks.includes(n.kind)), `${l.id}: ${n.kind}`).toBe(true)
  })
  it('shows for free only the pieces down or saturated', () => {
    const l = catalog
    const last = runLevel(l.start!, l, l.incident.seed).ticks.at(-1)!
    const shown = Object.keys(symptomTick(last).nodes)
    expect(shown).toContain('replica-1')
    expect(shown).not.toContain('client')
  })
})
