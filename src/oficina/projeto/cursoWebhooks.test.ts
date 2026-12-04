import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import type { TestResult } from '../exercise'
import { checkTests } from './checklist'
import { cursoWebhooks } from './cursoWebhooks'
import { referencia } from './cursoWebhooksRef'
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

/** The mistake a beginner makes at each stage: the payment without its delivery, a signature on another text, and giving up at the first failure. */
const NAIVE: [file: string, from: string, to: string][] = [
  ['src/db/entregas.ts', "await tx.query('INSERT INTO entregas (url, corpo) VALUES ($1, $2)', [url_notificacao, JSON.stringify(evento)])", ''],
  ['src/webhooks.ts', "'X-Webhook-Signature': 'sha256=' + assinatura,", "'X-Webhook-Signature': 'sha256=' + assinatura.slice(1),"],
  ['src/webhooks.ts', 'if (tentativas >= MAX_TENTATIVAS) await marcarFalhou', 'if (tentativas >= 1) await marcarFalhou'],
]

describe('curso do projeto Webhooks', () => {
  it('has three stages, each with a reference per framework', () => {
    expect(cursoWebhooks.id).toBe('webhooks')
    expect(cursoWebhooks.stages.map((s) => s.id)).toEqual(['fila', 'assinar', 'backoff'])
    for (const s of cursoWebhooks.stages) {
      expect(Object.values(s.reference.fetch).join(' ')).not.toContain('hono')
      expect(s.files.every((f) => f in s.reference.hono && f in s.reference.fetch)).toBe(true)
    }
  })

  for (const framework of ['hono', 'fetch'] as Framework[]) {
    describe(framework, () => {
      for (const [i, stage] of cursoWebhooks.stages.entries()) {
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
            const [file, from, to] = NAIVE[i]
            const files = { ...stage.reference[framework] }
            expect(files[file], file).toContain(from)
            files[file] = files[file].replace(from, to)
            expect((await run(project(files), stage)).passed).toBe(false)
          },
          60_000,
        )
      }
    })
  }
})

describe('passos guiados', () => {
  const curso = cursoWebhooks
  // Where the player starts each stage: the starter plus the course's base files, then the previous stage's reference.
  const before = (framework: Framework, i: number) => (i === 0 ? { ...starter('antes', framework).files, ...curso.baseFiles } : referencia(framework, i))

  it('guides every stage, with a short statement', () => {
    for (const s of curso.stages) {
      expect(s.steps?.length, s.id).toBeGreaterThanOrEqual(4)
      expect(s.steps!.length, s.id).toBeLessThanOrEqual(8)
      expect(s.statement.length, s.id).toBeLessThan(200)
      for (const step of s.steps!) expect(step.do, step.title).toBeTruthy()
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
