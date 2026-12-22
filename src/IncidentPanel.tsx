import { useId, useMemo, useState } from 'react'
import { Sparkline } from './Sparkline'
import { Stars } from './Stars'
import { HINTS, incidentStars } from './incidents'
import type { IncidentState } from './incidents'
import { nodeName, timeline } from './sim/debrief'
import { replay } from './sim/replay'
import type { TickResult } from './sim/engine'
import type { Architecture, Incident, Level } from './sim/model'

/** What each hint shows, in the order they come. */
const HINT_ACTIONS = ['Ver a utilização de cada peça', 'Ver o log do alerta', 'Ver onde está o problema']

const WAIT = { drops: 'nenhuma peça perde requisição', down: 'nenhuma peça cai', busy: 'nenhuma peça passa de 80% de uso' }

/** "No segundo 15, CDN 2 saiu do ar (junto com mais 5)": the first sign of the outage. */
function firstText(who: string, first: { t: number; reason: 'drops' | 'down' | 'busy'; others: number }): string {
  const what = first.reason === 'drops' ? 'passou da capacidade' : first.reason === 'down' ? 'saiu do ar' : 'passou de 80% de uso'
  return `No segundo ${first.t}, ${who} ${what}${first.others ? ` (junto com mais ${first.others})` : ''}.`
}

const pct = (n: number) => `${(Math.round(n * 1000) / 10).toLocaleString('pt-BR')}%`

/**
 * The incident on call (#227), in the brief card: the alert and how availability and p99 went,
 * the hints (each costs a star), and the diagnosis that opens the drawing for the fix.
 */
export function IncidentPanel({
  incident,
  level,
  start,
  outage,
  state,
  selected,
  onHint,
  onDiagnose,
}: {
  incident: Incident
  level: Level
  /** The drawing the incident opened with: the one the outage ran on. */
  start: Architecture
  /** Every second of the outage, at the incident's seed. */
  outage: TickResult[]
  state: IncidentState
  /** The piece picked on the canvas, named for the player. */
  selected?: { id: string; name: string }
  onHint: () => void
  /** Whether the piece and the cause are the right ones. */
  onDiagnose: (pieceId: string, causeId: string) => boolean
}) {
  const id = useId()
  const [cause, setCause] = useState<string | null>(null)
  const [wrong, setWrong] = useState(false)
  const events = useMemo(() => timeline(start, outage), [start, outage])
  const availability = outage.map((t) => (t.rps > 0 ? t.served / t.rps : 1))
  const p99 = outage.map((t) => t.p99Ms)
  const g = level.goals
  const frames = useMemo(() => replay(start, outage), [start, outage])
  const [at, setAt] = useState(0)
  const first = frames.first
  const name = (pieceId: string) => nodeName(start, pieceId).replace(/^./, (c) => c.toUpperCase())

  return (
    <div className="incident">
      <p className="incident__alert">{incident.alert}</p>
      <p>{level.briefing}</p>
      <div className="incident__charts">
        <div className="incident__chart">
          <span className="meter__name">Disponibilidade</span>
          <span className="incident__caption">
            {pct(Math.min(...availability))} no pior segundo · meta {pct(g.minAvailability)}
          </span>
          <Sparkline label="Disponibilidade por segundo durante o alerta" values={availability} length={outage.length} goal={g.minAvailability} max={1} />
        </div>
        <div className="incident__chart">
          <span className="meter__name">Latência p99</span>
          <span className="incident__caption">
            {Math.round(Math.max(...p99))} ms no pior segundo · meta {Math.round(g.maxP99Ms)} ms
          </span>
          <Sparkline
            label="Latência p99 por segundo durante o alerta"
            values={p99}
            length={outage.length}
            goal={g.maxP99Ms}
            max={Math.max(g.maxP99Ms * 1.5, ...p99)}
          />
        </div>
      </div>

      {state.diagnosed ? (
        <section className="incident__solved" aria-labelledby={`${id}-solved`}>
          <h3 id={`${id}-solved`}>Diagnóstico certo</h3>
          <p>{incident.explanation}</p>
          <section className="replay" aria-label="Replay da queda">
            <label className="scrub">
              <span>
                Rever a queda: segundo {at} de {frames.seconds - 1}
              </span>
              <input type="range" min={0} max={frames.seconds - 1} value={at} onChange={(e) => setAt(Number(e.target.value))} />
            </label>
            <p className="replay__now" role="status">
              {first
                ? at >= first.t
                  ? firstText(name(first.id), first)
                  : `Até o segundo ${first.t} ${WAIT[first.reason]}.`
                : 'Nenhuma peça passou de 80% de uso.'}
              {` Disponibilidade neste segundo: ${pct(frames.availability[at])}.`}
            </p>
            <ul className="replay__rows">
              {frames.rows.map((row) => {
                const use = row.utilization[at]
                const down = row.down[at]
                const state = first?.id === row.id && at >= first.t ? 'first' : down || use > 0.9 ? 'hot' : use > 0.7 ? 'warm' : 'ok'
                return (
                  <li key={row.id} className={`replay__row is-${state}`}>
                    <span className="replay__name">{name(row.id)}</span>
                    <span className="replay__bar" aria-hidden>
                      <span style={{ width: `${Math.min(100, use * 100)}%` }} />
                    </span>
                    <span className="replay__use">
                      {down ? 'fora do ar' : `${Math.round(use * 100)}%`}
                      {row.backlog && row.backlog[at] >= 1 ? `, fila ${Math.round(row.backlog[at]).toLocaleString('pt-BR')}` : ''}
                      {state === 'first' && ' · primeira'}
                    </span>
                  </li>
                )
              })}
            </ul>
          </section>
          <p className="hint">Agora corrija o desenho e rode a simulação: ela usa o mesmo tráfego do alerta.</p>
        </section>
      ) : (
        <>
          <section className="incident__hints" aria-labelledby={`${id}-hints`}>
            <h3 id={`${id}-hints`}>Dicas</h3>
            {state.hints >= 1 && <p>Os cartões mostram cada peça no último segundo do alerta: a carga, a utilização e o que ela perde.</p>}
            {state.hints >= 2 && (
              <ol className="incident__log" aria-label="Log do alerta">
                {events.map((e, i) => (
                  <li key={i}>
                    <span className="incident__at">{e.t}s</span> {e.text}
                  </li>
                ))}
              </ol>
            )}
            {state.hints >= 3 && <p>{incident.area}</p>}
            {state.hints < HINTS && (
              <button type="button" className="btn btn--ghost btn--small" onClick={onHint}>
                {HINT_ACTIONS[state.hints]} (custa uma estrela)
              </button>
            )}
          </section>

          <section className="incident__diagnosis" aria-labelledby={`${id}-diagnosis`}>
            <h3 id={`${id}-diagnosis`}>Diagnóstico</h3>
            <p>
              {selected ? (
                <>
                  Peça: <strong>{selected.name}</strong>
                </>
              ) : (
                'Selecione no desenho a peça que causou o alerta.'
              )}
            </p>
            <fieldset>
              <legend>Causa</legend>
              {incident.causes.map((c) => (
                <label key={c.id} className="incident__cause">
                  <input
                    type="radio"
                    name={`${id}-cause`}
                    value={c.id}
                    checked={cause === c.id}
                    onChange={() => {
                      setCause(c.id)
                      setWrong(false)
                    }}
                  />
                  {c.label}
                </label>
              ))}
            </fieldset>
            <button
              type="button"
              className="btn btn--ghost btn--small"
              disabled={!selected || !cause}
              onClick={() => selected && cause && setWrong(!onDiagnose(selected.id, cause))}
            >
              Confirmar diagnóstico
            </button>
            <p className="hint" role="status">
              {wrong ? 'Não é isso: a estrela do diagnóstico foi. Olhe os sintomas de novo.' : 'O desenho só abre para mudanças depois do diagnóstico certo.'}
            </p>
          </section>
        </>
      )}
      <p className="incident__stars">
        Se a correção passar: <Stars count={incidentStars(true, state)} />
      </p>
    </div>
  )
}
