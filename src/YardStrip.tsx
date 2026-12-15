import type { ReactNode } from 'react'
import { LockIcon } from './LockIcon'
import type { RunSummary } from './sim/engine'
import type { Goals } from './sim/model'
import { goalMarks, yardSteps } from './yard'
import type { StepState, YardInput } from './yard'

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
)

const STEPS: { key: keyof ReturnType<typeof yardSteps>; label: string; icon: ReactNode }[] = [
  { key: 'briefing', label: 'Briefing', icon: icon('M9 3.5h6v3H9zM15 5h3v15.5H6V5h3M9 11h6M9 15h4') },
  { key: 'build', label: 'Montar', icon: icon('M3.5 13h8v7.5h-8zM12.5 13h8v7.5h-8zM8 4.5h8V13H8z') },
  { key: 'run', label: 'Rodar', icon: icon('M8 5v14l11-7z') },
  { key: 'goals', label: 'Metas', icon: icon('M5 6.5l1.5 1.5L9 5.5M5 12.5l1.5 1.5L9 11.5M5 18.5l1.5 1.5L9 17.5M12 7h7M12 13h7M12 19h7') },
  {
    key: 'next',
    label: 'Próxima fase',
    icon: icon(
      'M2.5 6h11v10.5h-11zM13.5 9.5h4l3.5 4v3h-7.5M8.3 17.5a1.8 1.8 0 1 1-3.6 0a1.8 1.8 0 1 1 3.6 0M18.8 17.5a1.8 1.8 0 1 1-3.6 0a1.8 1.8 0 1 1 3.6 0',
    ),
  },
]

/** What a screen reader says after each step's name; the badge says it on screen. */
const STATE_TEXT: Record<StepState, string> = { done: 'feito', now: 'você está aqui', fail: 'falhou', todo: 'a fazer', lock: 'abre quando as metas passarem' }

const BADGE: Partial<Record<StepState, ReactNode>> = { done: '✓', fail: '✗', lock: <LockIcon /> }

/** The phase's steps as boxes on a belt (#183): Briefing, Montar, Rodar, Metas and the next phase. */
export function YardStrip({ input, goals, passed, onNext }: { input: YardInput; goals: Goals; passed?: RunSummary['passed']; onNext?: () => void }) {
  const states = yardSteps(input)
  const marks = passed && goalMarks(goals, passed)
  const missed = states.run === 'fail' && marks ? marks.filter((m) => !m.ok).map((m) => m.name) : []
  return (
    <>
      <ol className="yard" aria-label="Passos da fase">
        {STEPS.map(({ key, label, icon }) => {
          const state = states[key]
          if (!state) return null
          const body = (
            <>
              <span className="yard__box" aria-hidden="true">
                {key === 'goals' && marks ? (
                  <span className="yard__marks">
                    {marks.map((m) => (
                      <span key={m.name} className={m.ok ? 'is-ok' : 'is-bad'}>
                        {m.ok ? '✓' : '✗'}
                      </span>
                    ))}
                  </span>
                ) : (
                  icon
                )}
                {BADGE[state] && <span className="yard__badge">{BADGE[state]}</span>}
              </span>
              <span className="yard__label">
                {label}
                <span className="sr-only">
                  : {STATE_TEXT[state]}
                  {key === 'goals' && marks && ` (${marks.map((m) => `${m.name} ${m.ok ? 'passou' : 'falhou'}`).join(', ')})`}
                </span>
              </span>
            </>
          )
          return (
            <li key={key} className={`yard__step is-${state}`} aria-current={state === 'now' ? 'step' : undefined}>
              {key === 'next' && onNext && state !== 'lock' ? (
                <button type="button" className="yard__item yard__go" onClick={onNext}>
                  {body}
                </button>
              ) : (
                <span className="yard__item">{body}</span>
              )}
            </li>
          )
        })}
      </ol>
      {missed.length > 0 && (
        <p className="yard__next" role="status">
          Não passou em {missed.join(', ')}. Abra Metas, leia o diagnóstico e ajuste o desenho.
        </p>
      )}
    </>
  )
}
