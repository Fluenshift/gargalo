import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import type { TestResult } from '../exercise'
import { COURSES } from './courses'
import { cursoFundamentos } from './cursoFundamentos'
import { cursoTarefas } from './cursoTarefas'
import { revisaoCourse } from './revisao'
import { docsFor } from './docs'
import { blank, type Framework, type Project } from './project'
import { executeProjectTests } from './runtime'
import { evaluateStage, judgeTests, missingInFile, stepFor, stepTest, type ProjectCourse, type Stage, type StageResult } from './stage'

let pg: PGlite
beforeAll(async () => {
  pg = await PGlite.create()
}, 60_000)

async function run(project: Project, stage: Stage): Promise<StageResult> {
  const out: TestResult[] = []
  await executeProjectTests({ project, tests: judgeTests(stage), seed: stage.seed }, pg, ({ index, result }) => (out[index] = result))
  return evaluateStage(stage, out)
}

const failures = (r: StageResult) => [...r.tests, ...r.hidden, ...r.change].filter((t) => !t.passed).map((t) => t.name + ': ' + t.message)

const FRAMEWORKS: Framework[] = ['hono', 'fetch']

/** Where the player starts each delivery: the course's own project or first app, then the previous delivery's reference. */
const start = (course: ProjectCourse, framework: Framework, index: number) =>
  index > 0
    ? course.stages[index - 1].reference[framework]
    : (course.starter?.files ?? { ...blank('antes', framework).files, ...course.starterFiles?.[framework] })

/** A course with its own project (the code review) fixes its framework. */
const frameworksOf = (course: ProjectCourse): Framework[] => (course.starter ? [course.starter.framework] : FRAMEWORKS)

/** A beginner's mistake in one file: it passes the visible tests and loses a star. */
type Naive = [file: string, from: string, to: string]

/** The courses of the trail (#235), each delivery with its mistake where the spec names one. */
const COURSES_FROM_ZERO: { course: ProjectCourse; ids: string[]; naive: Partial<Record<Framework, (Naive | undefined)[]>> }[] = [
  {
    course: cursoFundamentos,
    ids: ['maquina', 'primeira-resposta', 'typescript', 'erros', 'tabela', 'recados'],
    naive: {
      hono: [
        undefined,
        // The body still reads as JSON, but the Content-Type says text (RN-3).
        ['src/index.ts', "c.json({ mensagem: 'olá' })", "c.text(JSON.stringify({ mensagem: 'olá' }))"],
        // Without the check, a missing name becomes "olá, undefined" (RN-5).
        ['src/saudacao.ts', "  if (!nome) return { mensagem: 'olá' }\n", ''],
        // Without trim, a name of spaces is a name (RN-6).
        ['src/index.ts', "nome.trim() === ''", "nome === ''"],
        // The author glued into the SQL: ' OR '1'='1 lists everyone's notes (RN-10).
        [
          'src/recados.ts',
          "'SELECT id, autor, texto FROM recados WHERE autor = $1 ORDER BY id', [autor]",
          `"SELECT id, autor, texto FROM recados WHERE autor = '" + autor + "' ORDER BY id"`,
        ],
        // The client's change missed: the board still lists the oldest first (RN-13).
        ['src/recados.ts', 'ORDER BY id DESC', 'ORDER BY id'],
      ],
      fetch: [
        undefined,
        ['src/index.ts', "Response.json({ mensagem: 'olá' })", "new Response(JSON.stringify({ mensagem: 'olá' }))"],
        ['src/saudacao.ts', "  if (!nome) return { mensagem: 'olá' }\n", ''],
        ['src/index.ts', "nome.trim() === ''", "nome === ''"],
        [
          'src/recados.ts',
          "'SELECT id, autor, texto FROM recados WHERE autor = $1 ORDER BY id', [autor]",
          `"SELECT id, autor, texto FROM recados WHERE autor = '" + autor + "' ORDER BY id"`,
        ],
        ['src/recados.ts', 'ORDER BY id DESC', 'ORDER BY id'],
      ],
    },
  },
  {
    course: cursoTarefas,
    ids: ['saude', 'criar-listar', 'uma-tarefa', 'validar', 'dono', 'avisos'],
    naive: {
      hono: [
        undefined,
        // Without trim, a title of spaces is a title (RN-1).
        ['src/index.ts', 'titulo.trim()', 'titulo'],
        // The id goes to the database as it came: /tarefas/abc is a 500 (RN-3).
        ['src/index.ts', 'return Number.isInteger(id) && id > 0 ? id : undefined', 'return texto'],
        undefined,
        // The owner checked in the list only: GET /tarefas/:id shows another student's task (RN-5).
        ['src/tarefas/repositorio.ts', "FROM tarefas WHERE id = $1 AND aluno = $2', [id, aluno])", "FROM tarefas WHERE id = $1', [id])"],
        // The route calls env.fetch itself: right with the real env, wrong with any other Avisador (the change).
        ['src/index.ts', 'await deps.avisador.tarefaConcluida(aluno, tarefa)', 'await avisadorDaEscola(c.env.fetch).tarefaConcluida(aluno, tarefa)'],
      ],
      fetch: [
        undefined,
        ['src/index.ts', 'titulo.trim()', 'titulo'],
        ['src/index.ts', 'return Number.isInteger(id) && id > 0 ? id : undefined', 'return texto'],
        undefined,
        ['src/tarefas/repositorio.ts', "FROM tarefas WHERE id = $1 AND aluno = $2', [id, aluno])", "FROM tarefas WHERE id = $1', [id])"],
        ['src/index.ts', 'await deps.avisador.tarefaConcluida(aluno, tarefa)', 'await avisadorDaEscola(env.fetch).tarefaConcluida(aluno, tarefa)'],
      ],
    },
  },
  {
    course: revisaoCourse,
    ids: ['vazamento', 'sql-injection', 'n-mais-um', 'corrida'],
    naive: {
      fetch: [
        // senha_hash taken out by hand: the next sensitive column, telefone, still leaks (RN-1).
        [
          'src/index.ts',
          "Response.json(await env.db.query('SELECT id, nome, email FROM usuarios ORDER BY id'))",
          "Response.json((await env.db.query('SELECT * FROM usuarios ORDER BY id')).map(({ senha_hash, ...u }: any) => u))",
        ],
        // Quotes stripped instead of a parameter: the attack stops, and Joana D'Arc can't be found (RN-4).
        [
          'src/index.ts',
          "'SELECT id, nome, email FROM usuarios WHERE nome = $1', [nome]",
          `"SELECT id, nome, email FROM usuarios WHERE nome = '" + nome.replaceAll("'", '') + "'"`,
        ],
        // A JOIN to read only orders with items: two queries, and the order with no items is gone (RN-5).
        [
          'src/index.ts',
          "env.db.query('SELECT id, cliente FROM pedidos ORDER BY id')",
          "env.db.query('SELECT DISTINCT p.id, p.cliente FROM pedidos p JOIN itens i ON i.pedido_id = p.id ORDER BY p.id')",
        ],
        // The sale is atomic, but the 409 goes out as plain JSON, not problem+json (RN-7).
        ['src/index.ts', "{ status: 409, headers: { 'Content-Type': 'application/problem+json' } }", '{ status: 409 }'],
      ],
    },
  },
]

for (const { course, ids, naive } of COURSES_FROM_ZERO) {
  describe(course.title, () => {
    it('has the deliveries of the spec, each with its review', () => {
      expect(course.stages.map((s) => s.id)).toEqual(ids)
      expect(course.stages.every((s) => s.review)).toBe(true)
    })

    for (const framework of frameworksOf(course)) {
      describe(framework, () => {
        const project = (files: Record<string, string>): Project => ({ id: 'curso', framework, files })
        const docs = new Map(docsFor(framework).flatMap((s) => s.entries.map((e) => [e.id, e])))

        for (const [i, stage] of course.stages.entries()) {
          const steps = stage.steps!.map((s) => stepFor(s, framework))

          it(`entrega ${i} ${stage.id}: a referência passa com as 3 estrelas`, async () => {
            const r = await run(project(stage.reference[framework]), stage)
            expect(failures(r)).toEqual([])
            expect(r).toMatchObject({ passed: true, stars: 3 })
          }, 60_000)

          it(`entrega ${i} ${stage.id}: onde o jogador parte, os testes visíveis falham`, async () => {
            expect((await run(project(start(course, framework, i)), stage)).passed).toBe(false)
          }, 60_000)

          const mistake = naive[framework]?.[i]
          if (mistake)
            it(`entrega ${i} ${stage.id}: o erro de iniciante passa nos visíveis e perde uma estrela`, async () => {
              const [file, from, to] = mistake
              const files = { ...stage.reference[framework] }
              expect(files[file], file).toContain(from)
              files[file] = files[file].replace(from, to)
              const r = await run(project(files), stage)
              expect(r.passed).toBe(true)
              expect(r.stars).toBeLessThan(3)
            }, 60_000)

          it(`${stage.id}: nothing to copy, no exact example and no "Digite"`, () => {
            for (const s of steps) {
              expect(s.example?.exact, s.title).toBeFalsy()
              expect(s.do ?? '', s.title).not.toMatch(/digite/i)
            }
          })

          it(`${stage.id}: a short statement, learn in at most 4 sentences, links to entries with an official page`, () => {
            expect(stage.statement.length).toBeLessThan(200)
            for (const s of steps) {
              expect(s.learn.split(/[.!?](?:\s|$)/).filter((t) => t.trim()).length, s.title).toBeLessThanOrEqual(4)
              const linked = [...s.learn.matchAll(/\]\(([\w-]+)\)/g)].map((m) => m[1])
              for (const id of [...(s.docs ?? []), ...linked]) expect(docs.get(id)?.url, s.title + ' → ' + id).toBeTruthy()
            }
          })

          it(`${stage.id}: every file check passes on the reference and fails where the player starts`, () => {
            for (const s of steps) {
              if (s.check?.kind !== 'file') continue
              expect(missingInFile(stage.reference[framework], s.check), s.title).toBeUndefined()
              expect(missingInFile(start(course, framework, i), s.check), s.title).toBeDefined()
            }
          })

          it(`${stage.id}: every request check answers as declared on the reference`, async () => {
            for (const s of steps) {
              if (s.check?.kind !== 'request') continue
              const out: TestResult[] = []
              await executeProjectTests(
                { project: { id: 'passo', framework, files: stage.reference[framework] }, tests: [stepTest(s.check)], seed: stage.seed },
                pg,
                ({ index, result }) => (out[index] = result),
              )
              expect(out[0], s.title).toMatchObject({ passed: true })
            }
          }, 60_000)
        }
      })
    }
  })
}

it('the trail is Fundamentos, then the Lista de tarefas, then the code review', () => {
  expect(COURSES).toEqual([cursoFundamentos, cursoTarefas, revisaoCourse])
  expect(cursoTarefas.after).toBe(cursoFundamentos.id)
  expect(revisaoCourse.after).toBe(cursoTarefas.id)
})
