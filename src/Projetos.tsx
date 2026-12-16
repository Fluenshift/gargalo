import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { logLocation } from './oficina/projeto/files'
import {
  type Framework,
  type Project,
  type ProjectEntry,
  loadProject,
  loadProjectList,
  removeProject,
  saveProject,
  saveProjectList,
  starter,
  blank,
} from './oficina/projeto/project'
import { exportFiles, slugOf } from './oficina/projeto/exportar'
import { forgetClient, loadClient, type Prefill } from './oficina/projeto/http'
import { buildOpenApi, requestsOf } from './oficina/projeto/openapi'
import { loadSavedResults } from './oficina/progress'
import { zip } from './oficina/projeto/zip'
import { folderEntries, readSubmission, zipEntries, type UploadEntry } from './oficina/projeto/envio'
import { dropDev, prewarm } from './oficina/projeto/runner'
import { Ajuda, Aprendido, Etapa, Lembrar, Resultados, StageStrip } from './Etapa'
import { useStage } from './useStage'
import { HttpClient } from './HttpClient'
import { COURSES, courseOf, isRetired, lockedBy } from './oficina/projeto/courses'
import { LockIcon } from './LockIcon'
import { toolsAt, type Tool } from './oficina/projeto/stage'
import { OpenApi } from './OpenApi'
import { Carga } from './Carga'
import type { CodeError, LogLine, RequestOutcome, Route } from './oficina/projeto/runtime'
import { PROJETOS_PATH, followLink, navigate } from './route'

const FRAMEWORKS: [Framework, string, string][] = [
  ['hono', 'Hono', 'um framework leve: menos código repetido em cada rota. Bom para começar.'],
  ['fetch', 'fetch puro', 'a API padrão da web, sem framework: você escreve o roteamento à mão.'],
]
const frameworkName = (f: Framework) => FRAMEWORKS.find(([k]) => k === f)![1]
const projectPath = (id: string) => `${PROJETOS_PATH}/${encodeURIComponent(id)}`
const message = (err: unknown) => (err instanceof Error ? err.message : String(err))

/** One text field with its action; `submit` returns why the value is refused, or undefined when it was taken. Esc cancels. */
function NameForm({
  label,
  initial,
  action,
  submit,
  onCancel,
}: {
  label: string
  initial: string
  action: string
  submit: (value: string) => string | undefined
  onCancel: () => void
}) {
  const id = useId()
  const [value, setValue] = useState(initial)
  const [problem, setProblem] = useState<string>()
  return (
    <form
      className="projeto__form"
      onSubmit={(e) => {
        e.preventDefault()
        setProblem(submit(value.trim()))
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel()
      }}
    >
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        value={value}
        // The form opens on a click that asked for it, so the field takes the focus.
        autoFocus
        spellCheck={false}
        aria-invalid={problem !== undefined}
        aria-describedby={problem ? `${id}-problem` : undefined}
        onChange={(e) => setValue(e.target.value)}
      />
      <span className="projeto__form-actions">
        <button type="submit" className="btn btn--ghost btn--small">
          {action}
        </button>
        <button type="button" className="btn btn--ghost btn--small" onClick={onCancel}>
          Cancelar
        </button>
      </span>
      {problem && (
        <p id={`${id}-problem`} className="projeto__problem" role="alert">
          {problem}
        </p>
      )}
    </form>
  )
}

interface ConsoleLine extends LogLine {
  error?: CodeError
}

const TOOL_NAMES: Record<Tool, string> = { requisicao: 'Requisição', console: 'Console', openapi: 'OpenAPI', carga: 'Carga' }

/**
 * One open project, the Oficina as a specification (#214), in the order of the work (#241): the briefing and the step, the kit, the envio,
 * the check, the help, then the tools on the last envio. On a wide screen (#251) the desk, from the kit on, sits beside the briefing.
 */
function ProjectView({ entry }: { entry: ProjectEntry }) {
  const [project, setProject] = useState<Project>(() => loadProject(entry.id) ?? starter(entry.id, entry.framework))
  // The tools work on the last envio: a request by hand, the logs, the API's contract, a load test.
  const [tool, setTool] = useState<Tool | null>(null)
  // "Testar agora" in a guided step: what the Requisição tool sends once (the step's earlier requests, then the one it opens with).
  const [prefill, setPrefill] = useState<Prefill>()
  const course = courseOf(entry.course)
  const [routes, setRoutes] = useState<Route[]>()
  const [logs, setLogs] = useState<ConsoleLine[]>([])
  const [saveFailed, setSaveFailed] = useState(false)
  const [warming, setWarming] = useState(true)
  const stage = useStage(project, course)
  /** Runs the stage's tests on the last envio, or on files just sent, before they reach this render. */
  const runTests = (sent?: Project) => {
    if (stage.running) return
    void stage.start(sent)
  }
  const open = (next: Tool) => {
    setTool((t) => (t === next ? null : next))
    setPrefill(undefined)
  }
  // A tab shows from the stage that teaches it; "Testar agora" opens Requisição even before.
  const tools = toolsAt(course, stage.index)
  const tabs = tool && !tools.includes(tool) ? [...tools, tool] : tools
  // "Testar agora" opens Requisição at the end of the desk: bring it into view (HttpClient brings in the answer once it arrives).
  // Nearest, so that on a wide screen only the desk's own scroll moves and the step the player clicked stays where it was.
  const toolPanel = useRef<HTMLElement>(null)
  useEffect(() => {
    if (prefill) toolPanel.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [prefill])

  useEffect(() => {
    prewarm()
      .catch(() => {})
      .finally(() => setWarming(false))
  }, [])

  // Every request the HTTP client sends leaves a line in the Console, then the project's own logs.
  const record = (method: string, sent: string, outcome: RequestOutcome) => {
    if (outcome.routes) setRoutes(outcome.routes)
    const head: ConsoleLine = {
      level: outcome.error ? 'error' : 'log',
      text: `${method} ${sent} → ${outcome.response?.status ?? 'erro'} · ${Math.round(outcome.ms)} ms`,
    }
    const notice: ConsoleLine[] = outcome.notice ? [{ level: 'warn', text: outcome.notice }] : []
    const error: ConsoleLine[] = outcome.error ? [{ level: 'error', text: outcome.error.message, error: outcome.error }] : []
    setLogs((l) => [...l, ...notice, head, ...outcome.logs, ...error])
  }

  /** "Baixar kit": the stage's kit, a Bun project with its visible tests (see exportar.ts), made here and handed over as a download. */
  const download = () => {
    const { history, saved } = loadClient(project.id)
    const openapi = buildOpenApi({ title: entry.name, routes, requests: requestsOf(history, saved) })
    const bytes = zip(exportFiles(project, { name: entry.name, course, results: loadSavedResults(), openapi, stage: stage.index }))
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/zip' }))
    Object.assign(document.createElement('a'), { href: url, download: `${slugOf(entry.name)}.zip` }).click()
    setTimeout(() => URL.revokeObjectURL(url), 0) // revoking in the same tick cancels the download in some browsers
  }

  /** "Enviar": the project written in the player's own IDE, as a folder or a .zip, becomes this project's files and is judged. */
  const [sendStatus, setSendStatus] = useState('')
  const [dragging, setDragging] = useState(false)
  const send = async (entries: () => UploadEntry[] | Promise<UploadEntry[]>) => {
    let got: Awaited<ReturnType<typeof readSubmission>>
    try {
      got = await readSubmission(await entries())
    } catch (err) {
      got = { error: message(err) }
    }
    if ('error' in got) return setSendStatus(got.error)
    const sent = { ...project, files: got.files }
    setProject(sent)
    // The envio is kept as the project's version on this browser.
    setSaveFailed(!saveProject(sent))
    const count = Object.keys(got.files).length
    setSendStatus(
      `Envio recebido às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}: ${count} ${count === 1 ? 'arquivo' : 'arquivos'}.`,
    )
    runTests(sent)
  }
  const sendZip = (file: File) => send(async () => zipEntries(new Uint8Array(await file.arrayBuffer())))

  // The yellow action follows the player: the kit until something was sent, then the envio until the stage passes.
  const sentOnce = !!(stage.run || stage.running || stage.passed)

  const head = (
    <div className="projeto__head">
      <a className="levels__map" href={PROJETOS_PATH} onClick={followLink}>
        ← Projetos
      </a>
      <h2 className="oficina__title">{entry.name}</h2>
      <span className="projeto__framework">{frameworkName(project.framework)}</span>
      <StageStrip s={stage} />
    </div>
  )
  // Below 900 px: the stage can be read, but the kit and the envio need a computer.
  const pcOnly = (
    <p className="projeto__pc" role="note">
      Para baixar o kit e enviar o projeto, abra a Oficina num computador. Aqui dá para ler a etapa e a documentação.
    </p>
  )

  // A course that left the Oficina (#247): the project keeps its files, and the kit is all it offers.
  if (isRetired(course))
    return (
      <div className="projeto">
        {head}
        {pcOnly}
        <section className="mesa__card" aria-labelledby="projeto-retirado">
          <h3 id="projeto-retirado" className="mesa__title">
            Este curso saiu da Oficina
          </h3>
          <p className="mesa__text">
            O curso {course.title} deu lugar a Fundamentos e à Lista de tarefas. Os seus arquivos continuam aqui: baixe o kit com eles e siga o projeto na sua
            IDE.
          </p>
          <p className="mesa__text">
            <button type="button" className="btn btn--primary" onClick={download}>
              Baixar kit
            </button>
          </p>
        </section>
      </div>
    )

  return (
    <div className="projeto">
      {head}
      {pcOnly}

      {/* What to read; beside it on a wide screen (#251), the desk and what comes back from the envio. */}
      <div className="projeto__leitura">
        {!stage.passed && <Lembrar s={stage} />}

        <section className="projeto__briefing" aria-label="Etapa">
          <Etapa
            s={stage}
            project={project}
            onTry={(next) => {
              setTool('requisicao')
              setPrefill(next)
            }}
          />
        </section>
      </div>

      <div className="projeto__lado">
        <div className="projeto__mesa" aria-label="Kit, envio e conferência" role="group">
          <section className="mesa__card" aria-labelledby="mesa-kit">
            <h3 id="mesa-kit" className="mesa__title">
              Baixe o kit e abra na sua IDE
            </h3>
            <p className="mesa__text">
              <button type="button" className={`btn ${sentOnce ? 'btn--ghost' : 'btn--primary'} btn--small`} onClick={download}>
                Baixar kit da etapa {stage.index + 1}
              </button>{' '}
              Depois rode <code>bun install</code> e <code>bun run test</code>.
            </p>
          </section>

          <section className="mesa__card" aria-labelledby="mesa-envio">
            <h3 id="mesa-envio" className="mesa__title">
              Envie para conferir
            </h3>
            <div
              className={`mesa__drop${dragging ? ' is-over' : ''}`}
              onDragOver={(e) => {
                e.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragging(false)
                const file = e.dataTransfer.files[0]
                if (file) void sendZip(file)
              }}
            >
              {/* Yellow once something was sent and until the stage passes; then "Ir para a etapa N" is. */}
              <label className={`btn ${sentOnce && !stage.passed ? 'btn--primary' : 'btn--ghost'} btn--small mesa__send`}>
                Enviar pasta
                <input
                  type="file"
                  className="sr-only"
                  ref={(el) => el?.setAttribute('webkitdirectory', '')}
                  onChange={(e) => {
                    const picked = [...(e.currentTarget.files ?? [])]
                    e.currentTarget.value = ''
                    if (picked.length) void send(() => folderEntries(picked))
                  }}
                />
              </label>
              <span>
                ou solte o <code>.zip</code> aqui, ou{' '}
                <label className="levels__map mesa__send">
                  escolha o .zip
                  <input
                    type="file"
                    accept=".zip,application/zip"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.currentTarget.files?.[0]
                      e.currentTarget.value = ''
                      if (file) void sendZip(file)
                    }}
                  />
                </label>
                . O jogo lê <code>src/</code> e <code>migrations/</code>.
              </span>
            </div>
            <p className="mesa__status" role="status">
              {sendStatus}
              {saveFailed && ' O navegador não deixou guardar o envio: ele vale só nesta visita.'}
            </p>
          </section>

          <section className="mesa__card mesa__card--despacho" aria-labelledby="mesa-conferencia">
            <h3 id="mesa-conferencia" className="mesa__title">
              Conferência
            </h3>
            <Resultados s={stage} project={project} warming={warming} />
            {sentOnce && (
              <button type="button" className="btn btn--ghost btn--small" onClick={() => runTests()} disabled={stage.running} aria-busy={stage.running}>
                Conferir o último envio de novo
              </button>
            )}
          </section>
        </div>

        {stage.passed && <Aprendido s={stage} project={project} />}

        <Ajuda s={stage} project={project} />

        {tabs.length > 0 && (
          <div className="projeto__mesa">
            <div className="mesa__tools segmented segmented--small" role="group" aria-label="Ferramentas do último envio">
              {tabs.map((t) => (
                <button key={t} type="button" aria-pressed={tool === t} onClick={() => open(t)}>
                  {TOOL_NAMES[t]}
                  {t === 'console' && logs.length > 0 && ` (${logs.length})`}
                </button>
              ))}
            </div>
            {tool && (
              <section ref={toolPanel} className="mesa__tool" aria-label={TOOL_NAMES[tool]}>
                {tool === 'requisicao' ? (
                  <HttpClient project={project} warming={warming} prefill={prefill} onSent={(d, outcome) => record(d.method, d.path, outcome)} />
                ) : tool === 'openapi' ? (
                  <OpenApi project={project} name={entry.name} routes={routes} />
                ) : tool === 'carga' ? (
                  <Carga project={project} routes={routes} />
                ) : logs.length === 0 ? (
                  <p className="oficina__note">Os console.log das requisições aparecem aqui.</p>
                ) : (
                  <div className="projeto__console">
                    <ol aria-label="Console">
                      {logs.map((l, i) => {
                        // A thrown error carries its place; one Hono caught and logged ends with it.
                        const at = l.error?.file ? { file: l.error.file, line: l.error.line } : logLocation(l.text)
                        return (
                          <li key={i} className={`projeto__log is-${l.level}`}>
                            <span className="projeto__level">{l.level}</span> {l.text}
                            {at && (
                              <span className="projeto__at">
                                {' '}
                                ({at.file}
                                {at.line !== undefined && `:${at.line}`})
                              </span>
                            )}
                          </li>
                        )
                      })}
                    </ol>
                    <button type="button" className="btn btn--ghost btn--small" onClick={() => setLogs([])}>
                      Limpar
                    </button>
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

/** The Projetos tab: the list, or the project `open` names. */
export function Projetos({ open }: { open?: string }) {
  const [list, setList] = useState(loadProjectList)
  const [name, setName] = useState('')
  const [framework, setFramework] = useState<Framework>('hono')
  const [courseId, setCourseId] = useState(COURSES[0].id)
  const results = loadSavedResults()
  const [renaming, setRenaming] = useState<string>()
  const [status, setStatus] = useState('')
  // On a first visit the course form waits behind "Escolher outro curso".
  const [chooseCourse, setChooseCourse] = useState(false)
  const update = (next: ProjectEntry[]) => {
    setList(next)
    if (!saveProjectList(next)) setStatus('O navegador não deixou salvar: os projetos valem só nesta visita.')
  }

  if (open !== undefined) {
    const entry = list.find((p) => p.id === open)
    if (entry) return <ProjectView key={entry.id} entry={entry} />
    return (
      <p>
        Projeto não encontrado.{' '}
        <a className="levels__map" href={PROJETOS_PATH} onClick={followLink}>
          Ver os projetos
        </a>
      </p>
    )
  }

  const start = (course: string, fw: Framework, projectName: string) => {
    const id = crypto.randomUUID().slice(0, 8)
    const first = courseOf(course).starter
    const base = courseOf(course).blank ? blank(id, fw) : starter(id, fw)
    const created = first ? { ...first, id } : { ...base, files: { ...base.files, ...courseOf(course).baseFiles, ...courseOf(course).starterFiles?.[fw] } }
    saveProject(created)
    update([...list, { id, name: projectName, framework: created.framework, course }])
    setName('')
    navigate(projectPath(id))
  }

  const create = (e: FormEvent) => {
    e.preventDefault()
    start(courseId, framework, name.trim() || courseOf(courseId).title)
  }

  // First visit: one obvious way in (the course built for beginners, in Hono); the full form stays below for anyone who knows what they want.
  const firstTime = list.length === 0

  const remove = async (entry: ProjectEntry) => {
    if (!confirm(`Apagar o projeto ${entry.name}, com os arquivos e o banco de desenvolvimento dele?`)) return
    removeProject(entry.id)
    forgetClient(entry.id)
    update(list.filter((p) => p.id !== entry.id))
    try {
      await dropDev(entry)
      setStatus(`Projeto ${entry.name} apagado.`)
    } catch (err) {
      setStatus(`Projeto ${entry.name} apagado, mas o banco dele não: ${message(err)}`)
    }
  }

  return (
    <div className="projetos">
      {firstTime && (
        <section className="projetos__start" aria-labelledby="projetos-start">
          <h2 id="projetos-start">Nunca escreveu uma API? Comece por aqui.</h2>
          <p>Você começa pela máquina: instalar o Bun, abrir o projeto na sua IDE e rodar os testes. Cada passo diz o que fazer, em que arquivo e por quê.</p>
          <p>
            Isto cria o curso {COURSES[0].title.split(':')[0]}, escrito com o Hono, um framework leve que deixa cada rota mais curta. É o caminho para quem está
            começando.
          </p>
          <div className="projetos__start-actions">
            <button type="button" className="btn btn--primary" onClick={() => start(COURSES[0].id, 'hono', 'Minha primeira API')}>
              Começar do zero
            </button>
            {!chooseCourse && (
              <button type="button" className="btn btn--ghost" onClick={() => setChooseCourse(true)}>
                Escolher outro curso
              </button>
            )}
          </div>
        </section>
      )}

      {(!firstTime || chooseCourse) && (
        <form className="projetos__new" onSubmit={create} aria-labelledby="projetos-new">
          <h2 id="projetos-new" className="projeto__label">
            {firstTime ? 'Escolha o curso' : 'Novo projeto'}
          </h2>
          {/* One card per course, in the order of the trail; the summary's lead ("Depois do básico") is the prerequisite. */}
          <fieldset className="projetos__courses">
            <legend>Curso</legend>
            {COURSES.map((c, i) => {
              const [when, what] = c.summary.includes(': ')
                ? [c.summary.slice(0, c.summary.indexOf(': ')), c.summary.slice(c.summary.indexOf(': ') + 2)]
                : ['', c.summary]
              // A course that waits for another can't be picked until that one is done (Fundamentos can't be skipped).
              const lock = lockedBy(c, results)
              return (
                <label key={c.id} className="projetos__course">
                  <input type="radio" name="course" value={c.id} checked={courseId === c.id} disabled={!!lock} onChange={() => setCourseId(c.id)} />
                  <span className="projetos__course-head">
                    <span className="projetos__course-n">{i + 1}</span>
                    <strong>{c.title}</strong>
                  </span>
                  {lock ? (
                    <span className="projetos__when">
                      <LockIcon /> Abre quando você terminar {lock.title.split(':')[0]}
                    </span>
                  ) : (
                    when && <span className="projetos__when">{when}</span>
                  )}
                  <span className="projetos__hint">{what.charAt(0).toUpperCase() + what.slice(1)}</span>
                </label>
              )
            })}
          </fieldset>
          {/* A course with its own starter (the code review) fixes the framework. */}
          {!courseOf(courseId).starter && (
            <fieldset className="projetos__framework projetos__choices">
              <legend>Framework</legend>
              {FRAMEWORKS.map(([f, label, hint]) => (
                <label key={f}>
                  <input type="radio" name="framework" value={f} checked={framework === f} onChange={() => setFramework(f)} />
                  <span>
                    {label} <span className="projetos__hint">· {hint}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          <label htmlFor="projetos-name">Nome</label>
          <input id="projetos-name" type="text" value={name} placeholder={courseOf(courseId).title} onChange={(e) => setName(e.target.value)} />
          {/* On a first visit "Começar do zero" is the one primary action. */}
          <button type="submit" className={`btn ${firstTime ? 'btn--ghost' : 'btn--primary'}`}>
            Criar projeto
          </button>
        </form>
      )}

      <p className="oficina__status" role="status" aria-live="polite">
        {status}
      </p>

      <section aria-labelledby="projetos-list">
        <h2 id="projetos-list" className="projeto__label">
          Seus projetos
        </h2>
        {list.length === 0 ? (
          <p className="oficina__note">Nenhum projeto ainda.</p>
        ) : (
          <ul className="projetos__list">
            {list.map((p) => (
              <li key={p.id}>
                {renaming === p.id ? (
                  <NameForm
                    label={`Novo nome de ${p.name}`}
                    initial={p.name}
                    action="Salvar"
                    submit={(value) => {
                      if (!value) return 'Escreva um nome.'
                      update(list.map((q) => (q.id === p.id ? { ...q, name: value } : q)))
                      setRenaming(undefined)
                    }}
                    onCancel={() => setRenaming(undefined)}
                  />
                ) : (
                  <>
                    <a className="projetos__name" href={projectPath(p.id)} onClick={followLink}>
                      {p.name}
                    </a>
                    <span className="projeto__framework">{frameworkName(p.framework)}</span>
                    <span className="projetos__actions">
                      <button type="button" className="btn btn--ghost btn--small" onClick={() => setRenaming(p.id)} aria-label={`Renomear ${p.name}`}>
                        Renomear
                      </button>
                      <button type="button" className="btn btn--ghost btn--small" onClick={() => remove(p)} aria-label={`Apagar ${p.name}`}>
                        Apagar
                      </button>
                    </span>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
