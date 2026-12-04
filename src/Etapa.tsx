import { javascript } from '@codemirror/lang-javascript'
import { highlightCode } from '@lezer/highlight'
import { Fragment, useEffect, useState, type FormEvent, type ReactNode, useRef } from 'react'
import { Stars } from './Stars'
import { highlight } from './oficina/editor'
import { revealedHints } from './oficina/progress'
import { info, type CheckInfo, type Verdict } from './oficina/projeto/checklist'
import { KEY_URL, ask, deleteKey, loadKey, saveKey } from './oficina/projeto/assistente'
import { buildContext } from './oficina/projeto/context'
import { docsFor } from './oficina/projeto/docs'
import type { Prefill } from './oficina/projeto/http'
import type { Project } from './oficina/projeto/project'
import type { StageState } from './useStage'
import { checkStep, missingInFile, splitStatement, stepFor, stepRequest, type Stage } from './oficina/projeto/stage'

const show = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v, null, 2))

const stepKey = (course: string, stage: string) => `gargalo:passo:${course}:${stage}`

/** The step remembered for a course and stage (0 when unknown), and a way to change it. */
function useStep(course: string, stageId: string, last: number) {
  const [step, setStep] = useState(() => {
    try {
      return Math.min(Math.max(Number(localStorage.getItem(stepKey(course, stageId))) || 0, 0), last)
    } catch {
      return 0
    }
  })
  const go = (i: number) => {
    setStep(i)
    try {
      localStorage.setItem(stepKey(course, stageId), String(i))
    } catch {
      // Private mode or full storage: the step is just not remembered.
    }
  }
  return [step, go] as const
}

const tsParser = javascript({ typescript: true }).language.parser

/** Read-only code with the editor's token colours. */
function Code({ code, label }: { code: string; label: string }) {
  const parts: ReactNode[] = []
  highlightCode(
    code,
    tsParser.parse(code),
    highlight,
    (text, classes) =>
      parts.push(
        classes ? (
          <span key={parts.length} className={classes}>
            {text}
          </span>
        ) : (
          text
        ),
      ),
    () => parts.push('\n'),
  )
  return (
    <pre className="code code--wrap passos__code" tabIndex={0} aria-label={label}>
      {parts}
    </pre>
  )
}

/** Text where `[term](doc-id)` becomes a link to that docs entry. */
const linked = (text: string, onDoc: (id: string) => void) =>
  text.split(/\[([^\]]+)\]\(([\w-]+)\)/).map((part, i, all) =>
    i % 3 === 1 ? (
      <button key={i} type="button" className="levels__map" onClick={() => onDoc(all[i + 1])}>
        {part}
      </button>
    ) : i % 3 === 2 ? null : (
      part
    ),
  )

interface GuidedProps {
  course: string
  stage: Stage
  project: Project
  onRun: () => void
  onOpenFile: (path: string) => void
  onTry: (prefill: Prefill) => void
  onDoc: (id: string) => void
}

/** A stage's guided steps (#137), one at a time: the concept, the pattern in code, its docs, and a check of that step alone. */
function Guiado({ course, stage, project, onRun, onOpenFile, onTry, onDoc }: GuidedProps) {
  const steps = stage.steps!.map((s) => stepFor(s, project.framework))
  const last = steps.length - 1
  const [step, go] = useStep(course, stage.id, last)
  // Per step this visit: true once "Conferir passo" passed, or what is missing.
  const [checked, setChecked] = useState<Record<number, true | string>>({})
  const [checking, setChecking] = useState(false)
  const s = steps[step]
  const card = useRef<HTMLElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  // The step on screen: on first render (twice under StrictMode) it is the same step, so opening a project never scrolls the page.
  const shown = useRef(step)
  // After Voltar/Prosseguir the panel keeps its scroll: bring the new step's title into view and give it focus.
  useEffect(() => {
    if (shown.current === step) return
    shown.current = step
    const el = card.current
    const panel = el?.closest<HTMLElement>('.projeto__side')
    // Wide screens: the sticky panel scrolls on its own, so move only it (the editor stays put). Narrow: the page scrolls.
    if (el && panel && panel.scrollHeight > panel.clientHeight) {
      const top = el.getBoundingClientRect().top - panel.getBoundingClientRect().top + panel.scrollTop - 12
      panel.scrollTo({ top, behavior: 'smooth' })
    } else el?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    title.current?.focus({ preventScroll: true })
  }, [step])
  const docs = docsFor(project.framework).flatMap((d) => d.entries)
  const result = checked[step]
  const request = s.check?.kind === 'request' ? s.check : undefined

  const check = async () => {
    const c = s.check!
    const at = step
    const done = (r: true | string) => setChecked((all) => ({ ...all, [at]: r }))
    if (c.kind === 'file') return done(missingInFile(project.files, c) ?? true)
    setChecking(true)
    try {
      done((await checkStep(project, c, stage.seed)) ?? true)
    } catch (err) {
      done(`Não deu para conferir: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setChecking(false)
    }
  }

  const next = () => {
    if (s.check && result !== true && !confirm('Você ainda não conferiu este passo. Prosseguir mesmo assim?')) return
    go(step + 1)
  }

  return (
    <div className="passos">
      <p className="oficina__statement">{stage.statement}</p>
      <section ref={card} className="passos__card" aria-label="Passo a passo">
        <p className="passos__count">
          Passo {step + 1} de {steps.length}
        </p>
        <div className="passos__body" aria-live="polite">
          <h4 ref={title} tabIndex={-1} className="passos__title">
            {s.title}
          </h4>
          {s.do ? (
            <p className="passos__do">
              <strong>Faça agora:</strong> {s.do}
            </p>
          ) : (
            <p className="oficina__statement">{linked(s.learn, onDoc)}</p>
          )}
        </div>
        {s.example && (
          <div className="passos__example">
            <p className="projeto__label">{s.example.exact ? `Digite em ${s.example.file}` : `Exemplo${s.example.file ? ` · ${s.example.file}` : ''}`}</p>
            <Code code={s.example.code} label={`${s.example.exact ? 'Código para digitar' : 'Exemplo de código'}: ${s.title}`} />
            {s.example.note && <p className="passos__note">{s.example.note}</p>}
          </div>
        )}
        {s.do && (
          <div className="passos__why">
            <p className="projeto__label">Por quê</p>
            <p className="oficina__statement">{linked(s.learn, onDoc)}</p>
          </div>
        )}
        {s.docs && (
          <p className="passos__docs">
            Ver na documentação:{' '}
            {s.docs.map((id, i) => {
              const e = docs.find((d) => d.id === id)
              return (
                <Fragment key={id}>
                  {e?.url && (
                    <>
                      <a className="levels__map" href={e.url} target="_blank" rel="noopener noreferrer">
                        {e.title} ↗
                      </a>{' '}
                    </>
                  )}
                  <button type="button" className="levels__map" onClick={() => onDoc(id)}>
                    {e?.url ? 'resumo' : (e?.title ?? id)}
                  </button>
                  {i < s.docs!.length - 1 && ' · '}
                </Fragment>
              )
            })}
          </p>
        )}
        {(s.file || s.check) && (
          <div className="etapa__actions">
            {s.file && (
              <button type="button" className="btn btn--ghost btn--small" onClick={() => onOpenFile(s.file!)}>
                Abrir {s.file}
              </button>
            )}
            {request && (
              <button type="button" className="btn btn--ghost btn--small" onClick={() => onTry({ request: stepRequest(request), before: request.before })}>
                Testar agora
              </button>
            )}
            {s.check && (
              <button type="button" className="btn btn--ghost btn--small" onClick={check} disabled={checking} aria-busy={checking}>
                Conferir passo
              </button>
            )}
          </div>
        )}
        {s.check && (
          <p className={`passos__check${result === true ? ' is-ok' : result ? ' is-missing' : ''}`} role="status">
            {checking ? 'Conferindo…' : result === true ? '✓ Passo conferido.' : result}
          </p>
        )}
        <ol className="passos__dots" aria-hidden="true">
          {steps.map((_, i) => (
            <li key={i} className={i === step ? 'is-current' : i < step ? 'is-done' : undefined} />
          ))}
        </ol>
        <div className="etapa__actions">
          <button type="button" className="btn btn--ghost btn--small" onClick={() => go(step - 1)} disabled={step === 0}>
            Voltar
          </button>
          {step < last ? (
            <button type="button" className="btn btn--primary btn--small" onClick={next}>
              Prosseguir
            </button>
          ) : (
            <button type="button" className="btn btn--primary btn--small" onClick={onRun}>
              Rodar os testes da etapa
            </button>
          )}
        </div>
      </section>
    </div>
  )
}

/** The statement one numbered step at a time (the owner found the whole text too long); "Ver tudo" shows it whole. The step is remembered per course and stage. */
function Passos({ course, stageId, statement, onRun }: { course: string; stageId: string; statement: string; onRun: () => void }) {
  const { intro, steps } = splitStatement(statement)
  const last = steps.length - 1
  const [step, go] = useStep(course, stageId, last)
  const [all, setAll] = useState(false)
  return (
    <div className="passos">
      {intro && !all && <p className="oficina__statement">{intro}</p>}
      {steps.length === 1 || all ? (
        <p className="oficina__statement passos__card">{all ? statement : steps[0]}</p>
      ) : (
        <section className="passos__card" aria-label="Passo a passo">
          <p className="passos__count">
            Passo {step + 1} de {steps.length}
          </p>
          <p className="oficina__statement passos__text" aria-live="polite" tabIndex={0}>
            {steps[step]}
          </p>
          <ol className="passos__dots" aria-hidden="true">
            {steps.map((_, i) => (
              <li key={i} className={i === step ? 'is-current' : i < step ? 'is-done' : undefined} />
            ))}
          </ol>
          <div className="etapa__actions">
            <button type="button" className="btn btn--ghost btn--small" onClick={() => go(step - 1)} disabled={step === 0}>
              Voltar
            </button>
            {step < last ? (
              <button type="button" className="btn btn--primary btn--small" onClick={() => go(step + 1)}>
                Prosseguir
              </button>
            ) : (
              <button type="button" className="btn btn--primary btn--small" onClick={onRun}>
                Último passo: rodar os testes
              </button>
            )}
          </div>
        </section>
      )}
      {steps.length > 1 && (
        <button type="button" className="levels__map passos__toggle" aria-pressed={all} onClick={() => setAll(!all)}>
          {all ? 'Ver em passos' : 'Ver tudo'}
        </button>
      )}
    </div>
  )
}

/** "Perguntar à IA" with the player's own Gemini key: tutor mode, the stage's context plus the question. */
function Assistente({ context }: { context: () => string }) {
  const [key, setKey] = useState(loadKey)
  const [draft, setDraft] = useState('')
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [problem, setProblem] = useState('')
  const [asking, setAsking] = useState(false)

  if (!key)
    return (
      <form
        className="projeto__slot etapa__ia"
        onSubmit={(e) => {
          e.preventDefault()
          if (!draft.trim()) return
          setProblem(saveKey(draft) ? '' : 'O navegador não deixou guardar a chave; ela vale só até fechar a aba.')
          setKey(draft.trim())
          setDraft('')
        }}
      >
        <p className="oficina__note">
          Use a sua chave da API do Gemini. Ela fica só neste navegador e vai direto para o Google; o gargalo não tem servidor e não vê a chave.{' '}
          <a className="levels__map" href={KEY_URL} target="_blank" rel="noopener noreferrer">
            Criar uma chave no Google AI Studio ↗
          </a>
        </p>
        <label htmlFor="etapa-ia-key" className="projeto__label">
          Chave da API do Gemini
        </label>
        <div className="etapa__ia-line">
          <input id="etapa-ia-key" type="password" autoComplete="off" spellCheck={false} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <button type="submit" className="btn btn--ghost btn--small" disabled={!draft.trim()}>
            Guardar chave
          </button>
        </div>
      </form>
    )

  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (!question.trim()) return
    setAsking(true)
    setProblem('')
    try {
      setAnswer(await ask(key, context(), question.trim()))
    } catch (err) {
      setProblem(err instanceof Error ? err.message : String(err))
    } finally {
      setAsking(false)
    }
  }

  return (
    <form className="projeto__slot etapa__ia" onSubmit={send}>
      <label htmlFor="etapa-ia-question" className="projeto__label">
        Sua pergunta
      </label>
      <textarea
        id="etapa-ia-question"
        rows={3}
        value={question}
        placeholder="Por que o teste de POST /produtos dá 404?"
        onChange={(e) => setQuestion(e.target.value)}
      />
      <p className="oficina__note">A IA recebe a etapa, os seus arquivos e o último erro. Ela explica e dá a próxima pista, sem entregar a solução.</p>
      <div className="etapa__actions">
        <button type="submit" className="btn btn--ghost btn--small" disabled={asking || !question.trim()} aria-busy={asking}>
          Perguntar
        </button>
        <button
          type="button"
          className="levels__map"
          onClick={() => {
            deleteKey()
            setKey('')
            setAnswer('')
            setProblem('')
          }}
        >
          Apagar chave
        </button>
      </div>
      <p className="oficina__status" role="status" aria-live="polite">
        {problem || (asking ? 'Perguntando ao Gemini…' : '')}
      </p>
      {answer && (
        <div className="etapa__ia-answer" aria-label="Resposta da IA">
          {answer}
        </div>
      )}
    </form>
  )
}

/** The course strip on top of the project: every stage, done, current or still closed, and the steps of the current one. */
export function StageStrip({ s }: { s: StageState }) {
  return (
    <nav className="faixa" aria-label={`Etapas do curso ${s.course.title}`}>
      <p className="faixa__where">
        {s.course.title} ·{' '}
        <strong>
          Etapa {s.index + 1} de {s.course.stages.length}
        </strong>
        : {s.stage.title}
      </p>
      {s.course.stages.length > 1 && (
        <ol className="faixa__stages">
          {s.course.stages.map((st, i) => {
            const done = s.done(i)
            const state = i === s.index ? 'Etapa atual' : done ? 'Feita' : s.open(i) ? 'Aberta' : 'Fechada: passe na etapa anterior'
            return (
              <li key={st.id} className={i === s.index ? 'is-current' : done ? 'is-done' : s.open(i) ? undefined : 'is-locked'}>
                <button
                  type="button"
                  onClick={() => s.go(i)}
                  disabled={s.running || !s.open(i)}
                  aria-current={i === s.index ? 'step' : undefined}
                  aria-label={`${i + 1}. ${st.title} (${state})`}
                  title={`${st.title} · ${state}`}
                >
                  <span className="faixa__n">{done && i !== s.index ? '✓' : i + 1}</span>
                  <span className="faixa__name">{st.title}</span>
                </button>
              </li>
            )
          })}
        </ol>
      )}
    </nav>
  )
}

/** The Testes panel under the editor: the run's status, the acceptance tests, the planted bugs and the explained error. */
export function Resultados({
  s,
  project,
  warming,
  onGoTo,
}: {
  s: StageState
  project: Project
  warming: boolean
  onGoTo: (file: string, line?: number) => void
}) {
  const { run, stage, explanation } = s
  const next = s.index + 1 < s.course.stages.length && s.passed
  return (
    <div className="projeto__slot resultados">
      <p className="oficina__status" role="status" aria-live="polite">
        {s.status || (warming ? 'Carregando o Postgres do navegador…' : '')}
      </p>
      {!run && !s.running && <p className="oficina__note">Rode os testes para conferir a etapa {s.index + 1}: o resultado aparece aqui, ao lado do código.</p>}

      {run && stage.bugs && (
        <section aria-labelledby="etapa-bugs" className="projeto__slot">
          <h4 id="etapa-bugs" className="projeto__label">
            Bugs plantados
          </h4>
          <ol className="oficina__results">
            {stage.bugs(run.result.tests).map((b) => (
              <li key={b.title} className={b.fixed ? 'is-passed' : 'is-failed'}>
                <p className="oficina__test">
                  <span>{b.fixed ? 'Corrigido' : 'Ainda presente'}</span> {b.title}
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {run && (
        <section aria-labelledby="etapa-results" className="projeto__slot">
          <h4 id="etapa-results" className="projeto__label">
            Testes de aceitação
          </h4>
          {run.result.passed && (
            <div className="stars-line">
              <Stars count={run.result.stars} />
              {run.xp > 0 && <span className="stars-line__xp">+{run.xp} XP</span>}
            </div>
          )}
          {explanation && (
            <div className="etapa__explain">
              <p>
                <strong>{explanation.title}</strong>
              </p>
              <p>{explanation.detail}</p>
              <p>Próximo passo: {explanation.next}</p>
            </div>
          )}
          <ol className="oficina__results">
            {run.result.tests.map((t, i) => (
              <li key={i} className={t.passed ? 'is-passed' : 'is-failed'}>
                <p className="oficina__test">
                  <span>{t.passed ? 'Passou' : 'Falhou'}</span> {t.name}
                </p>
                {t.message && (
                  <p>
                    {t.message}
                    {t.file && Object.hasOwn(project.files, t.file) && (
                      <>
                        {' '}
                        <button type="button" className="levels__map" onClick={() => onGoTo(t.file!, t.line)}>
                          Ir para {t.file}
                          {t.line !== undefined && `:${t.line}`}
                        </button>
                      </>
                    )}
                  </p>
                )}
                {'expected' in t && (
                  <div className="oficina__diff">
                    <div>
                      <h4>Esperado</h4>
                      <pre className="code code--wrap">{show(t.expected)}</pre>
                    </div>
                    <div>
                      <h4>Recebido</h4>
                      <pre className="code code--wrap">{show(t.received)}</pre>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
      {next && (
        <button type="button" className="btn btn--primary btn--small resultados__next" onClick={() => s.go(s.index + 1)}>
          Ir para a etapa {s.index + 2}: {s.course.stages[s.index + 1].title}
        </button>
      )}
    </div>
  )
}

/** The guide beside the editor: the current step, then, closed, the stage's details, hints and the framework's docs. */
export function Etapa({
  s,
  project,
  onGoTo,
  onOpenFile,
  onTry,
  onRun,
}: {
  s: StageState
  project: Project
  onGoTo: (file: string, line?: number) => void
  onOpenFile: (path: string) => void
  onTry: (prefill: Prefill) => void
  onRun: () => void
}) {
  const { course, stage, run, passed, failure, explanation } = s
  // Hints per stage the player asked for with "Ver próxima dica", on top of hint 1 and one per failed run.
  const [revealed, setRevealed] = useState<Record<string, number>>({})
  const [note, setNote] = useState('')
  const [assistant, setAssistant] = useState(false)
  const docsRef = useRef<HTMLDetailsElement>(null)

  const visibleHints = revealedHints(stage.hints, s.failed, revealed[stage.id] ?? 0)
  // Before a run, what the checklist asks; after, how the code did.
  // Verdicts only once the tests pass: an empty project "passing" a practice is a false signal, and stars need passing tests anyway.
  const checks: (CheckInfo & Partial<Verdict>)[] = run?.result.passed ? run.result.checklist : stage.checklist.map((c) => info(c.id))

  /** Opens the docs and brings that entry into view. */
  const showDoc = (id: string) => {
    docsRef.current!.open = true
    const entry = document.getElementById(`doc-${id}`)
    entry?.scrollIntoView({ block: 'start' })
    entry?.focus({ preventScroll: true })
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(buildContext({ project, stage, failure, explanation }))
      setNote('Contexto copiado: cole num assistente.')
    } catch {
      setNote('O navegador não deixou copiar.')
    }
  }

  return (
    <div className="projeto__slot etapa">
      <h3 className="etapa__title">{stage.title}</h3>
      {stage.steps ? (
        <Guiado
          key={`${course.id}:${stage.id}`}
          course={course.id}
          stage={stage}
          project={project}
          onRun={onRun}
          onOpenFile={onOpenFile}
          onTry={onTry}
          onDoc={showDoc}
        />
      ) : (
        <Passos key={`${course.id}:${stage.id}`} course={course.id} stageId={stage.id} statement={stage.statement} onRun={onRun} />
      )}
      <div className="etapa__actions etapa__help">
        <button type="button" className="levels__map" onClick={copy}>
          Copiar contexto
        </button>
        <button type="button" className="levels__map" aria-expanded={assistant} onClick={() => setAssistant(!assistant)}>
          Perguntar à IA
        </button>
      </div>
      {assistant && <Assistente context={() => buildContext({ project, stage, failure, explanation })} />}
      <p className="oficina__status" role="status" aria-live="polite">
        {note}
      </p>

      {passed && (
        <section aria-labelledby="etapa-explanation" className="projeto__slot">
          <h4 id="etapa-explanation" className="projeto__label">
            Por quê
          </h4>
          <p className="oficina__statement">{stage.explanation}</p>
        </section>
      )}

      {/* Closed by default: the current step is what the guide shows; the rest is one click away. */}
      <details className="etapa__details">
        <summary>Arquivos e boas práticas da etapa</summary>
        <p className="etapa__files">
          Arquivos:{' '}
          {stage.files.map((f, i) => (
            <Fragment key={f}>
              <span>
                {Object.hasOwn(project.files, f) ? (
                  <button type="button" className="levels__map" onClick={() => onGoTo(f)}>
                    {f}
                  </button>
                ) : (
                  `${f} (ainda não existe)`
                )}
                {i < stage.files.length - 1 && ','}
              </span>{' '}
            </Fragment>
          ))}
        </p>
        {stage.checklist.length > 0 && (
          <section aria-labelledby="etapa-checklist" className="projeto__slot">
            <h4 id="etapa-checklist" className="projeto__label">
              Boas práticas
            </h4>
            <ol className="oficina__results">
              {checks.map((c) => (
                <li key={c.id} className={c.passed === undefined ? undefined : c.passed ? 'is-passed' : 'is-failed'}>
                  <p className="oficina__test">
                    {c.passed !== undefined && <span>{c.passed ? 'Cumprida' : 'Falta'}</span>} {c.title}
                  </p>
                  <p>{c.passed === undefined ? c.why : c.passed ? c.message : `${c.message} ${c.fix}`}</p>
                </li>
              ))}
            </ol>
          </section>
        )}
      </details>

      {visibleHints.length > 0 && (
        // Without guided steps the hints are the help a stuck player needs: open; with steps, the step already guides.
        <details className="etapa__details" open={!stage.steps}>
          <summary>
            Dicas ({visibleHints.length} de {stage.hints.length})
          </summary>
          <ol className="oficina__hints">
            {visibleHints.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ol>
          {visibleHints.length < stage.hints.length && (
            <button type="button" className="btn btn--ghost btn--small" onClick={() => setRevealed((r) => ({ ...r, [stage.id]: (r[stage.id] ?? 0) + 1 }))}>
              Ver próxima dica
            </button>
          )}
        </details>
      )}

      <details className="etapa__docs" ref={docsRef}>
        <summary>Documentação</summary>
        {docsFor(project.framework).map((section) => (
          <section key={section.title} className="projeto__slot">
            <h4 className="projeto__label">{section.title}</h4>
            {section.entries.map((e) => (
              <div key={e.id} id={`doc-${e.id}`} className="etapa__doc" tabIndex={-1}>
                <p>
                  <strong>{e.title}.</strong> {e.text}
                </p>
                {e.url && (
                  <p>
                    <a className="levels__map" href={e.url} target="_blank" rel="noopener noreferrer">
                      Documentação oficial ↗
                    </a>
                  </p>
                )}
                {e.code && <pre className="code code--wrap">{e.code}</pre>}
              </div>
            ))}
          </section>
        ))}
      </details>
    </div>
  )
}
