import { PGlite } from '@electric-sql/pglite'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { RESULTS_KEY, XP_PER_LEVEL, XP_PER_STAR, totalXp } from '../../score'
import type { TestResult, TestStep } from '../exercise'
import { loadSavedResults } from '../progress'
import { prewarm, type StartWorker, type WorkerMessage } from '../runner'
import { ALL_COURSES, courseOf } from './courses'
import type { Project } from './project'
import { executeProjectTests, type ProjectTestsInput } from './runtime'
import {
  checkStep,
  evaluateStage,
  judgeTests,
  missingInFile,
  missingInResponse,
  resumeStage,
  runStage,
  saveStageResult,
  stagePassed,
  stageResultId,
  stageStars,
  stepFor,
  stepRequest,
  stepTest,
  toolsAt,
  type RequestCheck,
  type RunTests,
  type Stage,
} from './stage'

let pg: PGlite
beforeAll(async () => {
  pg = await PGlite.create()
}, 60_000)
afterEach(() => vi.unstubAllGlobals())

const MIGRATION = 'CREATE TABLE produtos (id serial PRIMARY KEY, nome text NOT NULL);'

/** A stage: create a product, then read it back at its Location; the hidden test asks for a 404 in problem+json. */
const stage: Stage = {
  id: 'criar-produto',
  title: 'Criar produto',
  statement: 'POST /produtos cria um produto; GET /produtos/:id lê.',
  files: ['src/index.ts', 'migrations/001_init.sql'],
  tests: [
    {
      name: 'cria e lê pelo Location',
      sequential: true,
      requests: [
        { request: { method: 'POST', path: '/produtos', body: { nome: 'Caneta' } }, expect: { status: 201 }, save: { onde: 'header.location', id: 'body.id' } },
        { request: { path: '{{onde}}' }, expect: { status: 200, body: { id: '{{id}}', nome: 'Caneta' } } },
      ],
      db: { sql: 'SELECT nome FROM produtos', rows: [{ nome: 'Caneta' }] },
    },
  ],
  hidden: [
    {
      name: 'produto que não existe responde 404 em problem+json',
      requests: [{ request: { path: '/produtos/99' }, expect: { status: 404, headers: { 'content-type': 'application/problem+json' } } }],
    },
  ],
  hints: ['a', 'b', 'c'],
  explanation: 'Location aponta o recurso novo.',
  reference: { hono: {}, fetch: {} },
}

const project = (select: string, notFound: string): Project => ({
  id: 'p',
  framework: 'fetch',
  files: {
    'src/index.ts': `export default { async fetch(req: Request, env: any): Promise<Response> {
  if (req.method === 'POST') {
    const [p] = await env.db.query('INSERT INTO produtos (nome) VALUES ($1) RETURNING id, nome', [(await req.json()).nome])
    return Response.json(p, { status: 201, headers: { Location: '/produtos/' + p.id } })
  }
  const [p] = await env.db.query('${select} FROM produtos WHERE id = $1', [Number(new URL(req.url).pathname.split('/')[2])])
  return p ? Response.json(p) : ${notFound}
} }`,
    'migrations/001_init.sql': MIGRATION,
  },
})

const PROBLEM =
  "Response.json({ type: 'about:blank', title: 'Não encontrado', status: 404 }, { status: 404, headers: { 'Content-Type': 'application/problem+json' } })"
const PLAIN = 'new Response(null, { status: 404 })'

/** What a worker answers: the project's tests run here on a real Postgres. */
async function results(p: Project, input = stage): Promise<TestResult[]> {
  const out: TestResult[] = []
  const tests = judgeTests(input)
  await executeProjectTests({ project: p, tests, seed: input.seed }, pg, ({ result }) => out.push(result))
  return out
}

describe('stageStars', () => {
  it('1 for the visible tests, +1 for the hidden ones, +1 for the requirement change', () => {
    expect(stageStars(false, true, true)).toBe(0)
    expect(stageStars(true, false, true)).toBe(1)
    expect(stageStars(true, false, false)).toBe(1)
    expect(stageStars(true, true, false)).toBe(2)
    expect(stageStars(true, true, true)).toBe(3)
  })
})

describe('evaluateStage', () => {
  it('gives 3 stars and their XP when the visible and hidden tests pass, with no change to count', async () => {
    const p = project('SELECT id, nome', PROBLEM)
    const r = evaluateStage(stage, await results(p))
    expect(r.tests).toMatchObject([{ name: 'cria e lê pelo Location', passed: true }])
    expect(r.hidden).toMatchObject([{ passed: true }])
    expect(r).toMatchObject({ passed: true, stars: 3, change: [], xp: XP_PER_LEVEL + 3 * XP_PER_STAR })
  })

  it('gives 1 star when a hidden test fails, 2 when the change fails, and none when a visible test fails', async () => {
    expect(evaluateStage(stage, await results(project('SELECT *', PLAIN)))).toMatchObject({ passed: true, stars: 1, hidden: [{ passed: false }] })
    const withChange: Stage = { ...stage, change: [{ name: 'lista', requests: [{ request: { path: '/produtos' }, expect: { status: 200 } }] }] }
    expect(evaluateStage(withChange, await results(project('SELECT id, nome', PROBLEM), withChange))).toMatchObject({ passed: true, stars: 2 })
    // No hidden tests: that group counts as passed, so the change alone decides the third star.
    const noHidden: Stage = { ...withChange, hidden: undefined }
    expect(stageStars(true, true, false)).toBe(evaluateStage(noHidden, await results(project('SELECT id, nome', PLAIN), noHidden)).stars)
    const broken: Project = {
      ...project('SELECT id, nome', PROBLEM),
      files: {
        ...project('SELECT id, nome', PROBLEM).files,
        'migrations/001_init.sql': 'CREATE TABLE produtos (id serial PRIMARY KEY, nome text, extra int NOT NULL);',
      },
    }
    const r = evaluateStage(stage, await results(broken))
    expect(r).toMatchObject({ passed: false, stars: 0, xp: 0, tests: [{ passed: false }] })
    // A short list of results (the worker died) is a failure, not a pass.
    expect(evaluateStage(stage, []).passed).toBe(false)
  })
})

describe('runStage', () => {
  afterAll(async () => {
    await prewarm(fakeWorker(() => []))
  })

  /** A worker that is ready at once and answers each batch of tests with `reply`. */
  const fakeWorker =
    (reply: (input: ProjectTestsInput) => TestResult[], posted: WorkerMessage[] = []): StartWorker =>
    (onMessage) => {
      queueMicrotask(() => onMessage({ ready: true }))
      return {
        postMessage: (input) => {
          posted.push(input)
          if ('tests' in input && 'project' in input) reply(input).forEach((result, index) => queueMicrotask(() => onMessage({ index, result })))
        },
        terminate: () => {},
      }
    }

  it('sends the visible tests then the hidden ones, with the seed, and judges what comes back', async () => {
    const posted: WorkerMessage[] = []
    const p = project('SELECT id, nome', PROBLEM)
    const start = fakeWorker(
      (input) =>
        input.tests.map((t) => ({
          name: t.name,
          passed: true,
          responses: [{ status: 404, headers: { 'content-type': 'application/problem+json' }, body: { type: 'x', title: 'y', status: 404 } }],
        })),
      posted,
    )
    const r = await runStage(p, { ...stage, seed: 'SELECT 1' }, start)
    expect(posted).toMatchObject([
      { project: p, seed: 'SELECT 1', tests: [{ name: 'cria e lê pelo Location' }, { name: 'produto que não existe responde 404 em problem+json' }] },
    ])
    expect(r).toMatchObject({ passed: true, stars: 3 })
  })
})

describe('saveStageResult', () => {
  it('keeps the best stars under projeto:<course>:<stage> and counts its XP once', () => {
    const data = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) })
    expect(stageResultId('ecommerce', 'health')).toBe('projeto:ecommerce:health')
    expect(saveStageResult('ecommerce', 'health', { stars: 2 }).xp).toBe(XP_PER_LEVEL + 2 * XP_PER_STAR)
    expect(saveStageResult('ecommerce', 'health', { stars: 1 }).xp).toBe(0)
    expect(saveStageResult('ecommerce', 'health', { stars: 0 }).xp).toBe(0)
    expect(saveStageResult('ecommerce', 'health', { stars: 3 }).xp).toBe(XP_PER_STAR)
    expect(JSON.parse(data.get(RESULTS_KEY)!)).toEqual({ 'projeto:ecommerce:health': { stars: 3, cost: 0, p99Ms: 0, availability: 1 } })
    expect(totalXp(loadSavedResults())).toBe(XP_PER_LEVEL + 3 * XP_PER_STAR)
  })
})

describe('resumeStage', () => {
  const course = { id: 'c', title: 'C', summary: '', stages: [stage, { ...stage, id: 'b' }, { ...stage, id: 'z' }] }
  const won = (...ids: string[]) => Object.fromEntries(ids.map((id) => [stageResultId('c', id), { stars: 1, cost: 0, p99Ms: 0, availability: 1 }]))

  it('opens the first stage not passed, and the last once all are', () => {
    expect(resumeStage(course, {})).toBe(0)
    expect(resumeStage(course, won('criar-produto'))).toBe(1)
    expect(resumeStage(course, won('criar-produto', 'b', 'z'))).toBe(2)
  })

  it('skips a new first stage the player never saw when later ones are saved', () => {
    expect(resumeStage(course, won('b'))).toBe(2)
  })

  it('counts a stage as passed only with a starred result of the same course', () => {
    expect(stagePassed(won('b'), 'c', 'b')).toBe(true)
    expect(stagePassed(won('b'), 'outro', 'b')).toBe(false)
    expect(stagePassed({ [stageResultId('c', 'b')]: { stars: 0, cost: 0, p99Ms: 0, availability: 1 } }, 'c', 'b')).toBe(false)
  })
})

// #241: a tool tab shows from the stage that teaches it; a course that teaches none shows them all, as before.
describe('toolsAt', () => {
  it('gives every tool in a course whose stages introduce none', () => {
    const course = { id: 'c', title: 'C', summary: '', stages: [stage, { ...stage, id: 'b' }] }
    expect(toolsAt(course, 0)).toEqual(['requisicao', 'console', 'openapi', 'carga'])
  })

  it('adds each tool at the stage that introduces it and keeps it after', () => {
    const course = {
      id: 'c',
      title: 'C',
      summary: '',
      stages: [stage, { ...stage, id: 'b', tools: ['requisicao' as const] }, { ...stage, id: 'd' }, { ...stage, id: 'e', tools: ['console' as const] }],
    }
    expect([0, 1, 2, 3].map((i) => toolsAt(course, i))).toEqual([[], ['requisicao'], ['requisicao'], ['requisicao', 'console']])
  })
})

describe('ALL_COURSES', () => {
  it('have distinct ids', () => {
    expect(new Set(ALL_COURSES.map((c) => c.id)).size).toBe(ALL_COURSES.length)
    expect(courseOf('nada').id).toBe('ecommerce')
    expect(courseOf(undefined).id).toBe('ecommerce')
  })
})

describe('course base files', () => {
  it('every helper a hint says comes from src/http.ts is in the files the course starts with', () => {
    for (const course of ALL_COURSES) {
      const hints = course.stages.flatMap((s) => s.hints).filter((h) => h.includes('src/http.ts'))
      if (!hints.length || course.id === 'ecommerce') continue // the orders course has the player write src/http.ts in its health stage
      const http = course.baseFiles?.['src/http.ts'] ?? course.starter?.files['src/http.ts']
      expect(http, course.id).toBeDefined()
      for (const name of ['ErroHttp', 'problema', 'idDe', 'achado'].filter((n) => hints.some((h) => h.includes(n))))
        expect(http, `${course.id}: ${name}`).toMatch(new RegExp(`export (class|function|const) ${name}[^\\w]`))
    }
  })
})

describe('guided steps', () => {
  it('a file check ignores spaces and quote style, and says what is missing', () => {
    const files = { 'src/index.ts': 'app.route( "/ola",ola )' }
    expect(missingInFile(files, { kind: 'file', path: 'src/index.ts', contains: ["app.route('/ola', ola)"] })).toBeUndefined()
    expect(missingInFile(files, { kind: 'file', path: 'src/index.ts', contains: ['app.notFound(', 'app.onError('] })).toBe(
      'Em src/index.ts ainda falta: app.notFound( · app.onError(',
    )
    expect(missingInFile(files, { kind: 'file', path: 'src/http.ts' })).toBe('Falta criar src/http.ts.')
  })

  it('a request check becomes one sequential acceptance test: its steps before, then its request, GET by default', () => {
    expect(stepTest({ kind: 'request', path: '/nada', status: 404 })).toEqual({
      name: 'GET /nada responde 404',
      sequential: true,
      requests: [{ request: { method: undefined, path: '/nada' }, expect: { status: 404 } }],
    })
    const login: TestStep = { request: { method: 'POST', path: '/login', body: { email: 'a@b.c' } }, save: { token: 'body.token' } }
    const check: RequestCheck = {
      kind: 'request',
      method: 'POST',
      path: '/pedidos',
      send: { body: { itens: [] }, headers: { Authorization: 'Bearer {{token}}' } },
      status: 201,
      body: { id: 1 },
      absent: ['senha'],
      maxQueries: 2,
      before: [login],
    }
    expect(stepRequest(check)).toEqual({ method: 'POST', path: '/pedidos', body: { itens: [] }, headers: { Authorization: 'Bearer {{token}}' } })
    expect(stepTest(check).requests).toEqual([
      login,
      { request: stepRequest(check), expect: { status: 201, body: { id: 1 }, absent: ['senha'], maxQueries: 2 } },
    ])
  })

  /** What the worker does for "Conferir passo", here on the file's Postgres. */
  const onPg: RunTests = async (p, tests, seed) => {
    const out: TestResult[] = []
    await executeProjectTests({ project: p, tests, seed }, pg, ({ index, result }) => (out[index] = result))
    return out
  }

  it('checkStep reads a file check from the files and runs a request check, saying what came back wrong', async () => {
    const p = project('SELECT id, nome', PROBLEM)
    expect(await checkStep(p, { kind: 'file', path: 'src/index.ts', contains: ['RETURNING'] })).toBeUndefined()
    expect(await checkStep(p, { kind: 'file', path: 'src/nada.ts' })).toBe('Falta criar src/nada.ts.')
    // Create, keep the id it answers, then read that product: one query, and no key it must not have.
    const flow: RequestCheck = {
      kind: 'request',
      path: '/produtos/{{id}}',
      status: 200,
      body: { nome: 'Caneta' },
      absent: ['senha'],
      maxQueries: 1,
      before: [{ request: { method: 'POST', path: '/produtos', body: { nome: 'Caneta' } }, expect: { status: 201 }, save: { id: 'body.id' } }],
    }
    expect(await checkStep(p, flow, undefined, onPg)).toBeUndefined()
    expect(await checkStep(p, { ...flow, absent: ['NOME'] }, undefined, onPg)).toBe(
      'Requisição 2 (GET /produtos/1): A resposta traz o campo nome, que não pode sair.',
    )
    expect(await checkStep(p, { ...flow, maxQueries: 0 }, undefined, onPg)).toBe(
      'Requisição 2 (GET /produtos/1): A requisição fez 1 consulta ao banco; o máximo é 0.',
    )
    expect(await checkStep(p, { ...flow, before: [{ ...flow.before![0], expect: { status: 200 } }] }, undefined, onPg)).toBe(
      'Requisição 1 (POST /produtos): Status diferente do esperado. Esperado 200, veio 201.',
    )
    expect(await checkStep(p, { kind: 'request', path: '/produtos/99', status: 200 }, undefined, onPg)).toBe(
      'Status diferente do esperado. Esperado 200, veio 404.',
    )
  })

  it('a failed result without a message still says something', () => {
    expect(missingInResponse({ name: 't', passed: true })).toBeUndefined()
    expect(missingInResponse({ name: 't', passed: false })).toBe('Resposta diferente do esperado.')
  })

  it("a step takes its framework's variant over the shared fields", () => {
    const step = { title: 'T', learn: 'Hono.', docs: ['a'], byFramework: { fetch: { learn: 'Fetch.' } } }
    expect(stepFor(step, 'fetch')).toMatchObject({ title: 'T', learn: 'Fetch.', docs: ['a'] })
    expect(stepFor(step, 'hono').learn).toBe('Hono.')
  })
})

describe('guided steps in every course', () => {
  it('every step says what to do now, and "Testar agora" only where the step has that button', () => {
    for (const course of ALL_COURSES)
      for (const stage of course.stages)
        for (const framework of ['hono', 'fetch'] as const)
          for (const s of (stage.steps ?? []).map((x) => stepFor(x, framework))) {
            const where = `${course.id}/${stage.id}: ${s.title}`
            expect(s.do, where).toBeTruthy()
            if (s.do!.includes('Testar agora')) expect(s.check?.kind, where).toBe('request')
          }
  })
})
