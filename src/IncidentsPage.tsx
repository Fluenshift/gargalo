import { useEffect, useRef } from 'react'
import { incidentUnlock, phasesUntil } from './career'
import type { Company, Passed } from './career'
import { INCIDENTS } from './incidents'
import { followLink, pathOf } from './route'
import { INCIDENTE_PREFIX } from './score'
import type { Results } from './score'
import { Stars } from './Stars'

function phasesLeft(by: Company, passed: Passed) {
  const n = phasesUntil(by, passed)
  return n === 1 ? 'Falta 1 fase.' : `Faltam ${n} fases.`
}

/** The incident list (/incidentes): systems that used to work and arrive broken, each with its alert. */
export function Incidents({ results, passed, onOpen }: { results: Results; passed: Passed; onOpen: (id: string) => void }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  return (
    <div className="career free">
      <header className="career__head">
        <h1 ref={heading} tabIndex={-1}>
          Incidentes
        </h1>
        <p className="career__lede">
          Você está de plantão. Cada sistema abaixo funcionava e chegou quebrado, e só o alerta diz o que o cliente sente. Leia os sintomas, aponte a peça e a
          causa, e só então corrija o desenho. Sem cronômetro: cada dica pedida custa uma estrela.
        </p>
      </header>
      <section className="free__section" aria-labelledby="incidents-open">
        <h2 id="incidents-open">Alertas</h2>
        <ul className="free__list">
          {INCIDENTS.map((l) => {
            const best = results[`${INCIDENTE_PREFIX}${l.id}`]
            // An incident already solved stays open, even if the career has not reached its pieces.
            const lock = best ? ({ unlocked: true } as const) : incidentUnlock(l, passed)
            const why = `incidente-trancado-${l.id}`
            return (
              <li key={l.id} className="free__card">
                <h3>{l.title}</h3>
                <p className="free__meta">{l.incident.alert}</p>
                {best ? <Stars count={best.stars} /> : <p className="hint">Ainda sem solução.</p>}
                {!lock.unlocked && (
                  <p className="hint" id={why}>
                    Trancado: usa peças que a Carreira apresenta em {lock.by.name}. {phasesLeft(lock.by, passed)}{' '}
                    <a className="levels__map" href={pathOf('fase')} onClick={followLink}>
                      Ir para a Carreira
                    </a>
                  </p>
                )}
                <div className="free__actions">
                  <button
                    type="button"
                    className="btn btn--ghost"
                    aria-disabled={!lock.unlocked}
                    aria-describedby={lock.unlocked ? undefined : why}
                    onClick={() => lock.unlocked && onOpen(l.id)}
                  >
                    {best ? 'Atender de novo' : 'Atender'}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
