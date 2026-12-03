import { PGlite } from '@electric-sql/pglite'
import { sign } from 'hono/jwt'
import { beforeAll, describe, expect, it } from 'vitest'
import type { TestResult } from '../exercise'
import { checkTests } from './checklist'
import { cursoJwt, TOKEN_FALSO, TOKEN_VENCIDO } from './cursoJwt'
import { referencia } from './cursoJwtRef'
import { docsFor } from './docs'
import { starter, type Framework, type Project } from './project'
import { executeProjectTests } from './runtime'
import { evaluateStage, missingInFile, stepFor, stepTest, type Stage, type StageResult } from './stage'

let pg: PGlite
beforeAll(async () => {
  pg = await PGlite.create()
}, 60_000)

async function run(project: Project, stage: Stage): Promise<StageResult> {
  const out: TestResult[] = []
  const tests = [...stage.tests, ...checkTests(stage.checklist)]
  await executeProjectTests({ project, tests, seed: stage.seed }, pg, ({ index, result }) => (out[index] = result))
  return evaluateStage(project, stage, out)
}

const failures = (r: StageResult) => [
  ...r.tests.filter((t) => !t.passed).map((t) => t.name + ': ' + t.message),
  ...r.checklist.filter((c) => !c.passed).map((c) => c.id + ': ' + c.message),
]

/** The mistake a beginner makes at each stage: login without the password, a token whose exp nobody checks, a refresh token that is read instead of spent. */
const NAIVE: Record<Framework, [file: string, from: string, to: string][]> = {
  hono: [
    ['src/routes/login.ts', ' || !(await confereSenha(senha, usuario.senha_hash))', ''],
    ['src/auth.ts', "verify(token, SEGREDO, 'HS256')", "verify(token, SEGREDO, { alg: 'HS256', exp: false })"],
    [
      'src/db/refresh.ts',
      'DELETE FROM refresh_tokens WHERE token = $1 AND expira_em > now() RETURNING usuario_id',
      'SELECT usuario_id FROM refresh_tokens WHERE token = $1 AND expira_em > now()',
    ],
  ],
  fetch: [
    ['src/routes/login.ts', ' || !(await confereSenha(senha, usuario.senha_hash))', ''],
    ['src/auth.ts', "  if (!(sessao.exp > Date.now() / 1000)) throw new ErroHttp(401, 'Token expirado', 'O token venceu: peça outro.')\n", ''],
    [
      'src/db/refresh.ts',
      'DELETE FROM refresh_tokens WHERE token = $1 AND expira_em > now() RETURNING usuario_id',
      'SELECT usuario_id FROM refresh_tokens WHERE token = $1 AND expira_em > now()',
    ],
  ],
}

describe('curso do projeto Auth com JWT', () => {
  it('has three stages, each with a reference per framework', () => {
    expect(cursoJwt.id).toBe('jwt')
    expect(cursoJwt.stages.map((s) => s.id)).toEqual(['login', 'protegida', 'refresh'])
    for (const s of cursoJwt.stages) {
      expect(s.reference.hono['src/auth.ts']).toContain("from 'hono/jwt'")
      expect(Object.values(s.reference.fetch).join('\n')).not.toContain('hono')
      expect(s.files.every((f) => f in s.reference.hono && f in s.reference.fetch)).toBe(true)
    }
  })

  it('the fixed tokens are what they claim: expired with the course secret, and live with another secret', async () => {
    expect(TOKEN_VENCIDO).toBe(await sign({ sub: '1', exp: 1700000000 }, 'segredo-de-desenvolvimento', 'HS256'))
    expect(TOKEN_FALSO).toBe(await sign({ sub: '1', exp: 4102444800 }, 'outro-segredo', 'HS256'))
    expect(referencia('hono', 1)['src/auth.ts']).toContain("const SEGREDO = 'segredo-de-desenvolvimento'")
    expect(referencia('fetch', 1)['src/auth.ts']).toContain("const SEGREDO = 'segredo-de-desenvolvimento'")
  })

  for (const framework of ['hono', 'fetch'] as Framework[]) {
    describe(framework, () => {
      for (const [i, stage] of cursoJwt.stages.entries()) {
        const project = (files: Record<string, string>): Project => ({ id: 'curso', framework, files })

        it(
          'etapa ' + (i + 1) + ' ' + stage.id + ': a referência passa com o checklist completo',
          async () => {
            const r = await run(project(stage.reference[framework]), stage)
            expect(failures(r)).toEqual([])
            expect(r).toMatchObject({ passed: true, stars: 3 })
          },
          60_000,
        )

        it(
          'etapa ' + (i + 1) + ' ' + stage.id + ': o código ingênuo falha nos testes',
          async () => {
            const [file, from, to] = NAIVE[framework][i]
            const files = { ...stage.reference[framework] }
            expect(files[file], file).toContain(from)
            files[file] = files[file].replace(from, to)
            expect((await run(project(files), stage)).passed).toBe(false)
          },
          60_000,
        )
      }

      it('etapa 1 login: sem access_token, ou com um token que vale um ano, falha', async () => {
        const stage = cursoJwt.stages[0]
        const auth = stage.reference[framework]['src/auth.ts']
        const without = 'access_token: await criarAccessToken(usuarioId),'
        const exp = 'Math.floor(Date.now() / 1000) + ACESSO_SEGUNDOS'
        expect(auth).toContain(without)
        expect(auth).toContain(exp)
        for (const [from, to] of [
          [without, ''],
          [exp, 'Math.floor(Date.now() / 1000) + 365 * 24 * 3600'],
          [exp, 'Math.floor(Date.now() / 1000)'],
        ]) {
          const r = await run({ id: 'curso', framework, files: { ...stage.reference[framework], 'src/auth.ts': auth.replace(from, to) } }, stage)
          expect(failures(r).join('\n'), to || 'sem access_token').toContain('login certo devolve um access token Bearer de 60 segundos')
        }
        // RFC 7519 allows a fractional exp; it must not trip the check.
        const fractional = auth.replace(exp, 'Date.now() / 1000 + ACESSO_SEGUNDOS')
        const ok = await run({ id: 'curso', framework, files: { ...stage.reference[framework], 'src/auth.ts': fractional } }, stage)
        expect(failures(ok)).toEqual([])
      }, 60_000)

      it('a token signed by this framework passes the exigirLogin of the other', async () => {
        const other: Framework = framework === 'hono' ? 'fetch' : 'hono'
        const out: TestResult[] = []
        const tests = [
          {
            name: 'aceita',
            requests: [{ request: { path: '/eu', headers: { Authorization: 'Bearer ' + (await tokenFrom(framework)) } }, expect: { status: 200 } }],
          },
        ]
        await executeProjectTests({ project: final(other), tests }, pg, ({ index, result }) => (out[index] = result))
        expect(out[0]).toMatchObject({ passed: true })
      }, 60_000)
    })
  }
})

const final = (framework: Framework): Project => ({ id: 'curso', framework, files: referencia(framework, 3) })

/** A fresh access token from the framework's own login. */
async function tokenFrom(framework: Framework): Promise<string> {
  const out: TestResult[] = []
  await executeProjectTests(
    {
      project: final(framework),
      tests: [
        {
          name: 'login',
          capture: true,
          requests: [{ request: { method: 'POST', path: '/login', body: { email: 'ana@exemplo.com', senha: 'senha-da-ana' } } }],
        },
      ],
    },
    pg,
    ({ index, result }) => (out[index] = result),
  )
  return (out[0].responses![0]!.body as { access_token: string }).access_token
}

describe('passos guiados', () => {
  const curso = cursoJwt
  // Where the player starts each stage: the starter plus the course's base files, then the previous stage's reference.
  const before = (framework: Framework, i: number) => (i === 0 ? { ...starter('antes', framework).files, ...curso.baseFiles } : referencia(framework, i))

  it('guides every stage, with a short statement', () => {
    for (const s of curso.stages) {
      expect(s.steps?.length, s.id).toBeGreaterThanOrEqual(4)
      expect(s.steps!.length, s.id).toBeLessThanOrEqual(8)
      expect(s.statement.length, s.id).toBeLessThan(200)
    }
  })

  for (const framework of ['hono', 'fetch'] as Framework[]) {
    describe(framework, () => {
      const ids = new Set(docsFor(framework).flatMap((s) => s.entries.map((e) => e.id)))

      it('has unique doc ids', () => {
        expect(ids.size).toBe(docsFor(framework).flatMap((s) => s.entries).length)
      })

      for (const [i, stage] of curso.stages.entries()) {
        const steps = stage.steps!.map((s) => stepFor(s, framework))

        it(stage.id + ': every docs id and [term](id) link exists', () => {
          for (const s of steps) {
            const linked = [...s.learn.matchAll(/\]\(([\w-]+)\)/g)].map((m) => m[1])
            for (const id of [...(s.docs ?? []), ...linked]) expect(ids.has(id), s.title + ' → ' + id).toBe(true)
          }
        })

        it(stage.id + ': learn stays short, at most 4 sentences', () => {
          for (const s of steps) expect(s.learn.split(/[.!?](?:\s|$)/).filter((t) => t.trim()).length, s.title).toBeLessThanOrEqual(4)
        })

        it(stage.id + ': every file check passes on the reference and fails where the player starts', () => {
          for (const s of steps) {
            if (s.check?.kind !== 'file') continue
            expect(missingInFile(stage.reference[framework], s.check), s.title).toBeUndefined()
            expect(missingInFile(before(framework, i), s.check), s.title).toBeDefined()
          }
        })
      }

      // A beginner who types every block, in order, from the starter: each check passes when it is reached, and each stage ends with 3 stars.
      it('typing each block in order passes every check and every stage', async () => {
        const files = before(framework, 0)
        for (const stage of curso.stages) {
          for (const step of stage.steps!.map((s) => stepFor(s, framework))) {
            if (step.example?.exact) files[step.example.file!] = step.example.code
            if (step.check?.kind === 'file') expect(missingInFile(files, step.check), step.title).toBeUndefined()
            if (step.check?.kind === 'request') {
              const out: TestResult[] = []
              await executeProjectTests(
                { project: { id: 'jogador', framework, files }, tests: [stepTest(step.check)], seed: stage.seed },
                pg,
                ({ index, result }) => (out[index] = result),
              )
              expect(out[0], step.title).toMatchObject({ passed: true })
            }
          }
          const r = await run({ id: 'jogador', framework, files }, stage)
          expect(failures(r), stage.id).toEqual([])
          expect(r.stars, stage.id).toBe(3)
        }
      }, 120_000)
    })
  }
})
