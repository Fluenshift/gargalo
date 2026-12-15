import { PGlite } from '@electric-sql/pglite'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { dependencies as GAME } from '../../../package.json'
import type { Results } from '../../score'
import { cursoFundamentos } from './cursoFundamentos'
import { cursoPedidos } from './cursoPedidos'
import { cursoWebhooks } from './cursoWebhooks'
import { exportFiles, importedPackages, slugOf, type ExportContext } from './exportar'
import { buildOpenApi } from './openapi'
import { blank, starter, type Project } from './project'
import { revisaoCourse, revisaoStarter } from './revisao'
import { stageResultId, type ProjectCourse, type Stage } from './stage'
import { unzip, zip } from './zip'

const last = cursoPedidos.stages.at(-1)!
const reference: Project = { id: 'p1', framework: 'hono', files: last.reference.hono }
const results: Results = Object.fromEntries(
  cursoPedidos.stages.map((s) => [stageResultId('ecommerce', s.id), { stars: 3, cost: 0, p99Ms: 0, availability: 1 }]),
)
const ctx = (over: Partial<ExportContext> = {}): ExportContext => ({
  name: 'Minha API de Pedidos',
  course: cursoPedidos,
  results,
  openapi: buildOpenApi({ title: 'Minha API de Pedidos', routes: [{ method: 'GET', path: '/produtos/:id' }], requests: [] }),
  ...over,
})

describe('exportFiles on the e-commerce reference project', () => {
  const files = exportFiles(reference, ctx())

  it("keeps the player's files and adds what runs outside the browser", () => {
    for (const path of Object.keys(reference.files)) expect(files[path]).toBe(reference.files[path])
    for (const path of [
      'package.json',
      'tsconfig.json',
      'docker-compose.yml',
      '.env.example',
      '.gitignore',
      'openapi.json',
      'README.md',
      'src/infra/banco.ts',
      'src/infra/migrar.ts',
      'src/infra/servidor.ts',
      'tests/suporte.ts',
    ])
      expect(files, path).toHaveProperty([path])
  })

  it('has one acceptance test file per completed stage: the latest in tests/, the earlier ones in tests/historico/', () => {
    const tests = Object.keys(files).filter((p) => p.endsWith('.test.ts'))
    expect(tests).toHaveLength(cursoPedidos.stages.length)
    expect(tests.filter((p) => !p.includes('historico'))).toEqual(['tests/etapa-07-auth.test.ts'])
    expect(files['tests/historico/etapa-01-primeiros-passos.test.ts']).toContain("from '../../src/infra/banco'")
    expect(files['tests/historico/etapa-03-produtos.test.ts']).toContain('Caneta')
    expect(JSON.parse(files['package.json']).scripts['test:historico']).toBe('bun test --timeout 60000 tests/historico')
    expect(files['tests/etapa-07-auth.test.ts']).toContain("from 'bun:test'")
  })

  it('tests the stage the kit is for, which fails until it is done, and keeps the passed ones in tests/historico/', () => {
    const health = { [stageResultId('ecommerce', 'health')]: { stars: 1, cost: 0, p99Ms: 0, availability: 1 } }
    const some = exportFiles(reference, ctx({ results: health }))
    expect(Object.keys(some).filter((p) => p.startsWith('tests/'))).toEqual([
      'tests/suporte.ts',
      'tests/historico/etapa-02-health.test.ts',
      'tests/etapa-03-produtos.test.ts',
    ])
    expect(some['README.md']).toContain('etapa atual, "CRUD de produtos"')
    const picked = exportFiles(reference, ctx({ results: health, stage: 4 }))
    expect(Object.keys(picked).filter((p) => p.startsWith('tests/etapa'))).toEqual(['tests/etapa-05-validacao.test.ts'])
    expect(some['README.md']).toContain('Health check (1 de 3 estrelas)')
    expect(exportFiles(reference, ctx({ results: {} }))['README.md']).toContain('_Nenhuma etapa concluída ainda._')
  })

  it("checks imports before the tests and keeps Bun's types out of the player's code", () => {
    expect(JSON.parse(files['package.json']).scripts.pretest).toBe('bun src/infra/conferir.ts')
    expect(files['src/infra/conferir.ts']).toContain('new Set(["hono","hono/http-exception","hono/jwt","zod"])')
    expect(JSON.parse(files['tsconfig.src.json'])).toMatchObject({ compilerOptions: { types: [] }, exclude: ['src/infra'] })
    expect(JSON.parse(files['tsconfig.bun.json'])).toMatchObject({ compilerOptions: { types: ['bun'] }, include: ['src/infra', 'tests'] })
  })

  // #240: the kit runs on Bun alone: Bun serves, runs TypeScript and tests, so Node, tsx and vitest are not needed.
  it('runs on Bun, with the dependencies the code imports and both databases', () => {
    const pkg = JSON.parse(files['package.json']) as Record<string, Record<string, string>> & { name: string }
    expect(pkg.name).toBe('minha-api-de-pedidos')
    expect(Object.keys(pkg.dependencies).sort()).toEqual(['@electric-sql/pglite', 'hono', 'pg', 'zod'])
    // The kit's tests run the same Postgres, Hono and zod the game checks with.
    expect(pkg.dependencies).toMatchObject({ '@electric-sql/pglite': GAME['@electric-sql/pglite'], hono: GAME.hono, zod: GAME.zod })
    expect(Object.keys(pkg.devDependencies).sort()).toEqual(['@types/bun', '@types/pg', 'typescript'])
    expect(pkg.scripts).toMatchObject({ start: 'bun src/infra/servidor.ts', migrar: 'bun src/infra/migrar.ts', test: 'bun test --timeout 60000 tests/etapa' })
    expect(Object.keys(files).filter((p) => p.startsWith('vitest'))).toEqual([])
    expect(files['src/infra/servidor.ts']).toContain('Bun.serve(')
    expect(files['tests/suporte.ts']).not.toContain('vitest')
    expect(importedPackages({ a: "import { z } from 'zod'\nimport x from 'node:fs'\nimport y from '@a/b/c'\nimport z2 from './local'" })).toEqual([
      '@a/b',
      'zod',
    ])
  })

  it('writes a README in Portuguese with every section', () => {
    const readme = files['README.md']
    for (const section of [
      '# Minha API de Pedidos',
      '## O que a API faz',
      '## Etapas concluídas',
      '## Como rodar',
      '### Com o Postgres do Docker (opcional)',
      '## Testes',
      '## Publicar no GitHub',
    ])
      expect(readme, section).toContain(section)
    expect(readme).toContain('`GET /produtos/{id}`')
    for (const command of ['bun install', 'bun start', 'bun run test', 'bun run migrar', 'bun run test:historico']) expect(readme, command).toContain(command)
    expect(readme).not.toMatch(/\bnpm\b|Node 22/)
    // #271: no shell-specific `export`; the .env that Bun reads works in PowerShell and bash alike.
    expect(readme).not.toMatch(/^export /m)
    expect(readme).toContain('cp .env.example .env')
    expect(readme).toContain('Health check (3 de 3 estrelas)')
    expect(readme).toContain('https://github.com/new')
    const commands = [
      'git config --global user.name',
      'git config --global user.email',
      'git init',
      'git add .',
      'git commit -m',
      'git branch -M main',
      'git remote add origin https://github.com/<seu-usuario>/<nome-do-repo>.git',
      'git push -u origin main',
    ]
    const at = commands.map((c) => readme.indexOf(c))
    expect(at.every((i) => i > 0)).toBe(true)
    expect(at).toEqual([...at].sort((a, b) => a - b))
    expect(readme).toContain('token de acesso pessoal')
    expect(readme).toContain('noreply')
  })

  it('holds the OpenAPI document as JSON', () => {
    expect(JSON.parse(files['openapi.json'])).toMatchObject({ openapi: '3.1.0', info: { title: 'Minha API de Pedidos' } })
  })

  it('exports a fetch puro project too, and a starter with no stage passed', () => {
    const f = exportFiles(starter('p2', 'fetch'), ctx({ results: {} }))
    expect(f['src/index.ts']).toContain('export default {')
    expect(f['README.md']).toContain('fetch puro')
    expect(Object.keys(f).filter((p) => p.startsWith('tests/etapa'))).toEqual(['tests/etapa-01-primeiros-passos.test.ts'])
  })

  it('makes a slug for the repository name', () => {
    expect(slugOf('Mão na Massa!')).toBe('mao-na-massa')
    expect(slugOf('???')).toBe('projeto-gargalo')
  })

  it('zips and unzips to the same files', () => {
    expect(unzip(zip(files))).toEqual(files)
    expect(unzip(zip(files))['README.md']).toContain('git push -u origin main')
  })
})

// #271: the first kit a beginner opens has only what delivery 1 uses: no Docker, no webhook store, no OpenAPI yet.
describe("Fundamentos' first kit", () => {
  const first: Project = { ...blank('mural', 'hono'), files: { ...blank('mural', 'hono').files, ...cursoFundamentos.starterFiles!.hono } }
  const files = exportFiles(first, ctx({ name: 'Mural de recados', course: cursoFundamentos, results: {}, stage: 0 }))

  it('carries the code, the tests and the runtime, and nothing a later delivery needs', () => {
    expect(Object.keys(files).sort()).toEqual([
      '.gitignore',
      'README.md',
      'package.json',
      'src/env.ts',
      'src/index.ts',
      'src/infra/banco.ts',
      'src/infra/conferir.ts',
      'src/infra/migrar.ts',
      'src/infra/servidor.ts',
      'tests/etapa-01-maquina.test.ts',
      'tests/suporte.ts',
      'tsconfig.bun.json',
      'tsconfig.json',
      'tsconfig.src.json',
    ])
    expect(files['src/infra/servidor.ts']).not.toContain('loja')
    expect(files['tests/suporte.ts']).not.toContain('loja')
    expect(JSON.parse(files['package.json']).scripts).not.toHaveProperty('banco')
  })

  it('has a README for a beginner: no Docker, PGlite or WASM, and no routes section before the OpenAPI tab', () => {
    const readme = files['README.md']
    expect(readme).not.toMatch(/Docker|PGlite|WASM|^export /m)
    expect(readme).not.toContain('## O que a API faz')
    expect(readme).not.toContain('test:historico')
    for (const command of ['bun install', 'bun start', 'bun run test']) expect(readme, command).toContain(command)
  })

  it('brings Docker, OpenAPI and the store back where the course uses them', () => {
    const tabela = cursoFundamentos.stages.findIndex((s) => s.id === 'tabela')
    const withSql = exportFiles(
      { ...first, files: cursoFundamentos.stages[tabela].reference.hono },
      ctx({ course: cursoFundamentos, results: {}, stage: tabela }),
    )
    expect(withSql).toHaveProperty(['docker-compose.yml'])
    const last = cursoFundamentos.stages.length - 1
    expect(exportFiles(first, ctx({ course: cursoFundamentos, results: {}, stage: last }))).toHaveProperty(['openapi.json'])
    const webhooks = cursoWebhooks.stages.at(-1)!
    const store = exportFiles({ id: 'w', framework: 'fetch', files: webhooks.reference.fetch }, ctx({ course: cursoWebhooks, results: {} }))
    expect(store).toHaveProperty(['src/infra/loja.ts'])
    expect(store['tests/suporte.ts']).toContain("from '../src/infra/loja'")
  })
})

// The exported src/infra files run here as they are, on PGlite; pg is not installed in this repo, so its adapter gets a Pool-shaped stand-in.
describe('the exported database adapter', () => {
  type Banco = {
    query(sql: string, params?: unknown[]): Promise<Record<string, unknown>[]>
    transaction<R>(fn: (tx: Banco) => Promise<R>): Promise<R>
    exec(sql: string): Promise<void>
  }
  let dir: string
  let pg: PGlite
  let mod: { pgBanco(pool: unknown): Banco; pgliteBanco(pg: PGlite): Banco; abrirBanco(url: string, pasta: string): Promise<Banco> }
  let migrar: (db: Banco, pasta: string) => Promise<string[]>

  beforeAll(async () => {
    pg = await PGlite.create()
    dir = mkdtempSync(join(tmpdir(), 'gargalo-exportar-'))
    const files = exportFiles(reference, ctx())
    for (const path of ['src/infra/banco.ts', 'src/infra/migrar.ts']) {
      mkdirSync(dirname(join(dir, path)), { recursive: true })
      writeFileSync(join(dir, path), files[path])
    }
    mod = (await import(/* @vite-ignore */ pathToFileURL(join(dir, 'src/infra/banco.ts')).href)) as typeof mod
    migrar = ((await import(/* @vite-ignore */ pathToFileURL(join(dir, 'src/infra/migrar.ts')).href)) as { migrar: typeof migrar }).migrar
  }, 60_000)
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  /** Pool and client as pg shapes them: query(sql, params) → { rows }, connect() → a client. One PGlite, so transactions don't overlap. */
  const fakePool = () => {
    const client = {
      query: async (sql: string, params?: unknown[]) => (params ? await pg.query(sql, params) : { rows: (await pg.exec(sql)).at(-1)?.rows ?? [] }),
      release: () => undefined,
    }
    return { ...client, connect: async () => client, end: async () => undefined }
  }

  const openers: [string, () => Banco][] = [
    ['pg', () => mod.pgBanco(fakePool())],
    ['PGlite', () => mod.pgliteBanco(pg)],
  ]
  for (const [name, open] of openers)
    describe(name, () => {
      const reset = () => pg.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public; CREATE TABLE t (id serial PRIMARY KEY, n text NOT NULL)')

      it('runs the contract the runtime makes: query with and without params, rows as objects', async () => {
        await reset()
        const db = open()
        expect(await db.query('INSERT INTO t (n) VALUES ($1), ($2) RETURNING id, n', ['a', 'b'])).toEqual([
          { id: 1, n: 'a' },
          { id: 2, n: 'b' },
        ])
        expect(await db.query('SELECT n FROM t ORDER BY id')).toEqual([{ n: 'a' }, { n: 'b' }])
        await expect(db.query('INSERT INTO t (n) VALUES ($1)', [null])).rejects.toThrow(/null value/)
      })

      it('commits a transaction and rolls it back when the function throws', async () => {
        await reset()
        const db = open()
        expect(await db.transaction(async (tx) => (await tx.query('INSERT INTO t (n) VALUES ($1) RETURNING id', ['ok']))[0].id)).toBe(1)
        await expect(
          db.transaction(async (tx) => {
            await tx.query('INSERT INTO t (n) VALUES ($1)', ['perdido'])
            throw new Error('falhou')
          }),
        ).rejects.toThrow('falhou')
        expect(await db.query('SELECT n FROM t')).toEqual([{ n: 'ok' }])
      })

      it('makes a nested transaction a savepoint: only the inner part is undone', async () => {
        await reset()
        const db = open()
        await db.transaction(async (tx) => {
          await tx.query('INSERT INTO t (n) VALUES ($1)', ['fora'])
          await tx
            .transaction(async (inner) => {
              await inner.query('INSERT INTO t (n) VALUES ($1)', ['dentro'])
              throw new Error('só o de dentro')
            })
            .catch(() => undefined)
          await tx.transaction((inner) => inner.query('INSERT INTO t (n) VALUES ($1)', ['aninhada']))
        })
        expect(await db.query('SELECT n FROM t ORDER BY id')).toEqual([{ n: 'fora' }, { n: 'aninhada' }])
      })

      it('applies the migrations once, in order, and tells which', async () => {
        await pg.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public')
        const db = open()
        const pasta = join(dir, 'migrations-' + name)
        mkdirSync(pasta, { recursive: true })
        writeFileSync(join(pasta, '010_b.sql'), 'ALTER TABLE a ADD COLUMN y int;')
        writeFileSync(join(pasta, '002_a.sql'), 'CREATE TABLE a (x int); INSERT INTO a VALUES (1);')
        expect(await migrar(db, pasta)).toEqual(['002_a.sql', '010_b.sql'])
        expect(await migrar(db, pasta)).toEqual([])
        expect(await db.query('SELECT x, y FROM a')).toEqual([{ x: 1, y: null }])
        writeFileSync(join(pasta, '011_ruim.sql'), 'CREATE TABLE a (z int);')
        await expect(migrar(db, pasta)).rejects.toThrow('A migração 011_ruim.sql falhou')
        expect((await db.query('SELECT name FROM _migrations ORDER BY name')).map((r) => r.name)).toEqual(['002_a.sql', '010_b.sql'])
      })

      // The first stage has no SQL yet, so a project may have no migrations/ folder at all.
      it('migrates nothing when the project has no migrations folder', async () => {
        expect(await migrar(open(), join(dir, 'sem-migracoes-' + name))).toEqual([])
      })
    })

  // A kit unzipped over an older one keeps its ./.dados, which an older Postgres made (pglite 0.5 ran PostgreSQL 18).
  it('says what to do when ./.dados came from a kit with another Postgres', async () => {
    const pasta = join(dir, '.dados')
    const antigo = await PGlite.create(pasta)
    await antigo.close()
    writeFileSync(join(pasta, 'PG_VERSION'), '18\n')
    await expect(mod.abrirBanco('', pasta)).rejects.toThrow(`Não deu para abrir o banco em ${pasta}. Se a pasta veio de um kit anterior`)
  })
})

// A downloaded project's tests/suporte.ts, run here as it is: the Revisão cases catch the leak and the N+1 there too.
describe('the exported acceptance runner', () => {
  type Caso = Stage['tests'][number]
  type Banco = { exec(sql: string): Promise<void>; close(): Promise<void> }
  type Suporte = { abrirBanco(): Promise<Banco>; rodar(banco: Banco, caso: Caso): Promise<void> }
  const dirs: string[] = []
  afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })))

  /** The exported project in a folder of its own (node_modules linked, so its imports resolve), and a database ready for one case. */
  async function exported(project: Project, course: ProjectCourse, stage: Stage) {
    const passed = { [stageResultId(course.id, stage.id)]: { stars: 3, cost: 0, p99Ms: 0, availability: 1 } }
    const files = exportFiles(project, ctx({ name: course.title, course, results: passed }))
    const dir = mkdtempSync(join(tmpdir(), 'gargalo-suporte-'))
    dirs.push(dir)
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true })
      writeFileSync(join(dir, path), text)
    }
    // 'junction' needs no admin rights on Windows; elsewhere Node ignores the type and makes a plain symlink.
    symlinkSync(join(process.cwd(), 'node_modules'), join(dir, 'node_modules'), 'junction')
    const suporte = (await import(/* @vite-ignore */ pathToFileURL(join(dir, 'tests/suporte.ts')).href)) as Suporte
    const { migrar } = (await import(/* @vite-ignore */ pathToFileURL(join(dir, 'src/infra/migrar.ts')).href)) as {
      migrar(db: Banco, pasta: string): Promise<string[]>
    }
    const banco = await suporte.abrirBanco()
    // What preparar() does, with the migrations folder spelled out (it reads ./migrations from where npm test runs).
    const rodar = async (caso: Caso) => {
      await banco.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public')
      await migrar(banco, join(dir, 'migrations'))
      if (stage.seed) await banco.exec(stage.seed)
      await suporte.rodar(banco, caso)
    }
    return { rodar, close: () => banco.close() }
  }

  it('fails the leak and the N+1 of the buggy project, and passes their cases once they are fixed', async () => {
    const [vazamento, , nMaisUm] = revisaoCourse.stages
    const buggy = await exported(revisaoStarter, revisaoCourse, vazamento)
    await expect(buggy.rodar(vazamento.tests[0])).rejects.toThrow(/a resposta traz o campo senha_hash, que não pode sair/)
    await expect(buggy.rodar(nMaisUm.tests[0])).rejects.toThrow(/consultas ao banco/)
    await buggy.close()
    const fixed = await exported({ ...revisaoStarter, files: nMaisUm.reference.fetch }, revisaoCourse, nMaisUm)
    for (const caso of [...vazamento.tests, ...nMaisUm.tests]) await fixed.rodar(caso)
    await fixed.close()
  }, 60_000)

  it("runs Fundamentos' first delivery without the store: the starter fails, the reference passes", async () => {
    const [maquina] = cursoFundamentos.stages
    const files = { ...blank('mural', 'fetch').files, ...cursoFundamentos.starterFiles!.fetch }
    const before = await exported({ id: 'mural', framework: 'fetch', files }, cursoFundamentos, maquina)
    await expect(before.rodar(maquina.tests[0])).rejects.toThrow(/fora do ar/)
    await before.close()
    const after = await exported({ id: 'mural', framework: 'fetch', files: maquina.reference.fetch }, cursoFundamentos, maquina)
    for (const caso of maquina.tests) await after.rodar(caso)
    await after.close()
  }, 60_000)

  it('passes the webhooks cases: env.fetch reaches the test store there too', async () => {
    const stage = cursoWebhooks.stages.at(-1)!
    const project: Project = { id: 'webhooks', framework: 'fetch', files: stage.reference.fetch }
    const webhooks = await exported(project, cursoWebhooks, stage)
    for (const caso of stage.tests) await webhooks.rodar(caso)
    await webhooks.close()
  }, 60_000)
})
