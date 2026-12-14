import { describe, expect, it } from 'vitest'
import { FRESH_INCIDENT, HINTS, INCIDENTS, INCIDENT_FIXES, diagnoses, findIncident, incidentStars, loadIncidentState } from './incidents'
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
