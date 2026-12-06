import { javascript } from '@codemirror/lang-javascript'
import { highlightCode } from '@lezer/highlight'
import { Fragment, useEffect, useState, type FormEvent, type ReactNode, useRef } from 'react'
import { Stars } from './Stars'
import { highlight } from './oficina/editor'
import { unlockedHints } from './oficina/progress'
import { isRight, returningQuestions } from './oficina/projeto/aprendido'
import { KEY_URL, ask, deleteKey, loadKey, saveKey } from './oficina/projeto/assistente'
import { buildContext } from './oficina/projeto/context'
import { docsFor, type DocEntry } from './oficina/projeto/docs'
import type { Prefill } from './oficina/projeto/http'
import type { Project } from './oficina/projeto/project'
import type { StageState } from './useStage'
import { checkStep, missingInFile, stepFor, stepRequest, type Question, type Stage } from './oficina/projeto/stage'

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

/** Text where `[term](doc-id)` links the term to its official page (#233); our own helpers stay plain text. */
const linked = (text: string, docs: DocEntry[]) =>
  text.split(/\[([^\]]+)\]\(([\w-]+)\)/).map((part, i, all) => {
    if (i % 3 === 2) return null
    const url = i % 3 === 1 && docs.find((d) => d.id === all[i + 1])?.url
    return url ? <Official key={i} url={url} label={part} /> : part
  })

const Official = ({ url, label }: { url: string; label: string }) => (
  <a className="levels__map" href={url} target="_blank" rel="noopener noreferrer">
    {label} ↗
  </a>
)

interface GuidedProps {
  course: string
  stage: Stage
  project: Project
  onRun: () => void
  onTry: (prefill: Prefill) => void
}

/** A stage's guided steps (#137), one at a time: the concept, the pattern in code, its docs, and a check of that step alone. */
function Guiado({ course, stage, project, onRun, onTry }: GuidedProps) {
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
  // After Voltar/Prosseguir: bring the new step's title into view and give it focus.
  useEffect(() => {
    if (shown.current === step) return
    shown.current = step
    card.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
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
            <p className="oficina__statement">{linked(s.learn, docs)}</p>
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
            <p className="oficina__statement">{linked(s.learn, docs)}</p>
          </div>
        )}
        {s.docs && (
          <p className="passos__docs">
            Ver na documentação:{' '}
            {s.docs.map((id, i) => {
              const e = docs.find((d) => d.id === id)!
              return (
                <Fragment key={id}>
                  <Official url={e.url!} label={e.title} />
                  {i < s.docs!.length - 1 && ' · '}
                </Fragment>
              )
            })}
          </p>
        )}
        {s.check && (
          <div className="etapa__actions">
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
            <button type="button" className="btn btn--ghost btn--small" onClick={next}>
              Prosseguir
            </button>
          ) : (
            <button type="button" className="btn btn--ghost btn--small" onClick={onRun}>
              Conferir o último envio
            </button>
          )}
        </div>
      </section>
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

/** "3 de 4": how many of a group passed. */
const count = (tests: { passed: boolean }[]) => `${tests.filter((t) => t.passed).length} de ${tests.length}`

/** The check of the last envio: its status, the stars, each group of tests, the planted bugs and the explained error. */
export function Resultados({ s, project, warming }: { s: StageState; project: Project; warming: boolean }) {
  const { run, stage, explanation } = s
  const next = s.index + 1 < s.course.stages.length && s.passed
  return (
    <div className="projeto__slot resultados">
      <p className="oficina__status" role="status" aria-live="polite">
        {s.status || (warming ? 'Carregando o Postgres do navegador…' : '')}
      </p>
      {!run && !s.running && <p className="oficina__note">Envie o projeto para conferir a etapa {s.index + 1}: o resultado aparece aqui.</p>}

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
            Resultado do último envio
          </h4>
          {run.result.passed && (
            <div className="stars-line">
              <Stars count={run.result.stars} />
              {stage.review && (
                <span className="stars-line__revisao" role="img" aria-label={s.reviewStar ? 'Estrela de revisão ganha' : 'Estrela de revisão ainda não ganha'}>
                  <span className="stars">{s.reviewStar ? '★' : '☆'}</span> revisão
                </span>
              )}
              {run.xp > 0 && <span className="stars-line__xp">+{run.xp} XP</span>}
            </div>
          )}
          <dl className="despacho">
            <div>
              <dt>Testes visíveis</dt>
              <dd>{count(run.result.tests)}</dd>
            </div>
            {stage.hidden && (
              <div>
                <dt>Testes escondidos</dt>
                <dd>{count(run.result.hidden)}</dd>
              </div>
            )}
            {stage.change && (
              <div>
                <dt>Mudança de requisito</dt>
                <dd>{count(run.result.change)}</dd>
              </div>
            )}
          </dl>
          {/* Hidden tests say which rule they check, never the request: the kit doesn't have them. */}
          {[...run.result.hidden, ...run.result.change]
            .filter((t) => !t.passed)
            .map((t) => (
              <p key={t.name} className="despacho__fail">
                <strong>{t.name}</strong> {t.message}
              </p>
            ))}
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
                      <span className="projeto__at">
                        {' '}
                        ({t.file}
                        {t.line !== undefined && `:${t.line}`})
                      </span>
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

/** The briefing (#241): 1, what this stage builds, with its rules and contract when it has them; 2, the current step. */
export function Etapa({ s, project, onTry, onRun }: { s: StageState; project: Project; onTry: (prefill: Prefill) => void; onRun: () => void }) {
  const { course, stage } = s
  return (
    <div className="etapa">
      <div className="etapa__parte">
        <h3 className="mesa__title">
          <span className="mesa__n">1</span>
          {stage.title}
        </h3>
        <p className="oficina__statement">{stage.statement}</p>
        {stage.rules && (
          <section aria-labelledby="etapa-regras">
            <h4 id="etapa-regras" className="projeto__label">
              Regras de negócio
            </h4>
            <ul className="etapa__rules">
              {stage.rules.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          </section>
        )}
        {stage.contract && (
          <div className="etapa__contract" role="region" aria-labelledby="etapa-contrato" tabIndex={0}>
            <table>
              <caption id="etapa-contrato" className="projeto__label">
                Contrato
              </caption>
              <thead>
                <tr>
                  <th scope="col">Endpoint</th>
                  <th scope="col">Entrada</th>
                  <th scope="col">Saída</th>
                  <th scope="col">Erros</th>
                </tr>
              </thead>
              <tbody>
                {stage.contract.map((line) => (
                  <tr key={line.endpoint}>
                    <th scope="row">
                      <code>{line.endpoint}</code>
                    </th>
                    <td>{line.input ? <code>{line.input}</code> : '–'}</td>
                    <td>
                      <code>{line.output}</code>
                    </td>
                    <td>{line.errors ?? '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {stage.steps && (
        <div className="etapa__parte">
          <h3 className="mesa__title">
            <span className="mesa__n">2</span>Passo a passo
          </h3>
          <Guiado key={`${course.id}:${stage.id}`} course={course.id} stage={stage} project={project} onRun={onRun} onTry={onTry} />
        </div>
      )}
    </div>
  )
}

/** One review question (#242), one pick: a wrong one shows why and the step where the concept came in; it comes back in a later stage. */
function Pergunta({ q, done, onAnswer }: { q: Question; done: boolean; onAnswer: (right: boolean) => { xp: number; star: boolean } }) {
  const [picked, setPicked] = useState(done ? q.answer : undefined)
  const [gain, setGain] = useState({ xp: 0, star: false })
  const right = picked === q.answer
  return (
    <fieldset className="pergunta">
      <legend>{q.text}</legend>
      <div className="pergunta__options">
        {q.options.map((option, i) => {
          const mark = picked === undefined ? '' : i === q.answer ? 'is-right' : i === picked ? 'is-wrong' : ''
          return (
            <button
              key={option}
              type="button"
              className={`pergunta__option ${mark}`}
              aria-pressed={picked === i}
              // aria-disabled, not disabled: the focus stays on the pick while the verdict is read out.
              aria-disabled={picked !== undefined}
              onClick={() => {
                if (picked !== undefined) return
                setPicked(i)
                setGain(onAnswer(i === q.answer))
              }}
            >
              {mark && <span aria-hidden="true">{mark === 'is-right' ? '✓ ' : '✗ '}</span>}
              {option}
            </button>
          )
        })}
      </div>
      <p className="pergunta__feedback" role="status" aria-live="polite">
        {picked !== undefined && (
          <>
            <span className={`pergunta__verdict ${right ? 'is-right' : 'is-wrong'}`}>{right ? 'Certo' : 'Não é essa'}</span> {q.why}
            {!right && ` Esse conceito entrou no passo “${q.step}”.`}
            {gain.xp > 0 && (
              <strong>
                {' '}
                +{gain.xp} XP{gain.star && ', com a estrela de revisão'}
              </strong>
            )}
          </>
        )}
      </p>
    </fieldset>
  )
}

/** "O que você aprendeu" (#242), once the stage passed: its concepts with their official pages, and its questions toward the review star. */
export function Aprendido({ s, project }: { s: StageState; project: Project }) {
  const { course, stage } = s
  const docs = docsFor(project.framework).flatMap((d) => d.entries)
  if (!stage.review) return null
  return (
    <section className="mesa__card" aria-labelledby="aprendido-title">
      <h3 id="aprendido-title" className="mesa__title">
        <span className="mesa__n">6</span>O que você aprendeu
      </h3>
      <ul className="aprendido__concepts" aria-label="Conceitos da etapa">
        {stage.review.concepts.map((id) => {
          const doc = docs.find((d) => d.id === id)
          return doc && <li key={id}>{doc.url ? <Official url={doc.url} label={doc.title} /> : doc.title}</li>
        })}
      </ul>
      <p className="mesa__text">
        {s.reviewStar ? 'Você ganhou a estrela de revisão desta etapa.' : 'Acerte todas as perguntas para ganhar a estrela de revisão.'}
      </p>
      {stage.review.questions.map((q) => (
        <Pergunta key={`${stage.id}:${q.id}`} q={q} done={isRight(s.learned, course.id, stage.id, q.id)} onAnswer={(right) => s.respond(stage, q.id, right)} />
      ))}
    </section>
  )
}

/** At the start of a stage: a question back from each of the two stages before (#242), recalled before the new work. */
export function Lembrar({ s }: { s: StageState }) {
  const back = returningQuestions(s.course, s.index)
  if (!back.length) return null
  return (
    <section className="mesa__card" aria-labelledby="lembrar-title">
      <h3 id="lembrar-title" className="mesa__title">
        Para lembrar
      </h3>
      <p className="mesa__text">Antes de começar, responda de memória sobre as etapas anteriores.</p>
      {back.map(({ stage, question }) => (
        <Pergunta key={`${stage.id}:${question.id}`} q={question} done={false} onAnswer={(right) => s.respond(stage, question.id, right)} />
      ))}
    </section>
  )
}

/** Help under the check: why the stage works once it passed, the hints and the stage's files after a failed envio (#241), and the assistant. */
export function Ajuda({ s, project }: { s: StageState; project: Project }) {
  const { stage, passed, failure, explanation } = s
  // Hints the player asked for with "Ver próxima dica", per stage, on top of one per failed envio.
  const [revealed, setRevealed] = useState<Record<string, number>>({})
  const [note, setNote] = useState('')
  const [assistant, setAssistant] = useState(false)

  const visibleHints = unlockedHints(stage.hints, s.failed + (revealed[stage.id] ?? 0))

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(buildContext({ project, stage, failure, explanation }))
      setNote('Contexto copiado: cole num assistente.')
    } catch {
      setNote('O navegador não deixou copiar.')
    }
  }

  return (
    <section className="projeto__ajuda" aria-label="Ajuda">
      {passed && (
        <section aria-labelledby="etapa-explanation" className="projeto__slot">
          <h4 id="etapa-explanation" className="projeto__label">
            Por quê
          </h4>
          <p className="oficina__statement">{stage.explanation}</p>
        </section>
      )}

      {s.failed > 0 && (
        <>
          <details className="etapa__details" open>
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
          <details className="etapa__details">
            <summary>Arquivos da etapa</summary>
            <p className="etapa__files">
              Arquivos:{' '}
              {stage.files.map((f, i) => (
                <Fragment key={f}>
                  <span>
                    {Object.hasOwn(project.files, f) ? <code>{f}</code> : `${f} (ainda não está no envio)`}
                    {i < stage.files.length - 1 && ','}
                  </span>{' '}
                </Fragment>
              ))}
            </p>
          </details>
        </>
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
    </section>
  )
}
