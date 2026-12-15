// Source text of the files "Baixar projeto" adds to the player's: the Postgres adapter, migrations, server and test support.
// They are code for the exported Bun project (not run by the game), kept as plain strings; exportar.test.ts runs the adapter, the migrations
// and the test support, so these files must also run on Node: no Bun-only API outside servidor.ts.

export const BANCO = String.raw`// The same db contract the Oficina gives your code, { query(sql, params), transaction(fn) }, over Postgres.
// DATABASE_URL set: pg against that server (docker compose up -d). Not set: PGlite, Postgres in WASM, saved in ./.dados.
import type { PGlite, Transaction } from '@electric-sql/pglite'

export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>
  transaction<R>(fn: (tx: Db) => Promise<R>): Promise<R>
  /** Several statements at once, no parameters: what migrations are. */
  exec(sql: string): Promise<void>
}

export interface Banco extends Db {
  close(): Promise<void>
}

/** What this file needs from pg's Pool and its clients. */
export interface PgClient {
  query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }>
  release?(): void
}
export interface PgPool extends PgClient {
  connect(): Promise<PgClient>
  end(): Promise<void>
}

let savepoints = 0

/** A transaction inside a transaction is a savepoint: a throw undoes only the inner part. */
function emTransacao(client: PgClient): Db {
  const db: Db = {
    query: async <T>(sql: string, params?: unknown[]) => (await client.query(sql, params)).rows as T[],
    exec: async (sql) => void (await client.query(sql)),
    async transaction(fn) {
      const name = 'sp_' + ++savepoints
      await client.query('SAVEPOINT ' + name)
      try {
        const result = await fn(db)
        await client.query('RELEASE SAVEPOINT ' + name)
        return result
      } catch (err) {
        await client.query('ROLLBACK TO SAVEPOINT ' + name)
        throw err
      }
    },
  }
  return db
}

export function pgBanco(pool: PgPool): Banco {
  return {
    query: async <T>(sql: string, params?: unknown[]) => (await pool.query(sql, params)).rows as T[],
    exec: async (sql) => void (await pool.query(sql)),
    async transaction(fn) {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const result = await fn(emTransacao(client))
        await client.query('COMMIT')
        return result
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined)
        throw err
      } finally {
        client.release?.()
      }
    },
    close: () => pool.end(),
  }
}

function pgliteTx(tx: Transaction): Db {
  const db: Db = {
    query: async <T>(sql: string, params?: unknown[]) => (await tx.query<T>(sql, params)).rows,
    exec: async (sql) => void (await tx.exec(sql)),
    async transaction(fn) {
      const name = 'sp_' + ++savepoints
      await tx.query('SAVEPOINT ' + name)
      try {
        const result = await fn(db)
        await tx.query('RELEASE SAVEPOINT ' + name)
        return result
      } catch (err) {
        await tx.query('ROLLBACK TO SAVEPOINT ' + name)
        throw err
      }
    },
  }
  return db
}

export function pgliteBanco(pg: PGlite): Banco {
  return {
    query: async <T>(sql: string, params?: unknown[]) => (await pg.query<T>(sql, params)).rows,
    exec: async (sql) => void (await pg.exec(sql)),
    transaction: (fn) => pg.transaction((tx) => fn(pgliteTx(tx))),
    close: () => pg.close(),
  }
}

export async function abrirBanco(url = process.env.DATABASE_URL, pasta = process.env.PGLITE_DIR ?? './.dados'): Promise<Banco> {
  if (url) {
    const { default: pg } = await import('pg')
    // count(*) and sum() come back as bigint text from pg; PGlite gives numbers.
    pg.types.setTypeParser(20, Number)
    return pgBanco(new pg.Pool({ connectionString: url }) as unknown as PgPool)
  }
  const { PGlite } = await import('@electric-sql/pglite')
  try {
    return pgliteBanco(await PGlite.create(pasta))
  } catch (err) {
    // Postgres only opens the files its own major version made, and a newer kit can bring a newer one (PGlite 0.6 is PostgreSQL 19).
    throw new Error(
      'Não deu para abrir o banco em ' + pasta + '. Se a pasta veio de um kit anterior, com outra versão do Postgres, apague-a e rode de novo: ' +
        'as migrações criam as tabelas outra vez, vazias.',
      { cause: err },
    )
  }
}
`

export const MIGRAR = String.raw`// Applies the files in migrations/ that are not in _migrations yet, in numeric order, each in its own transaction.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { abrirBanco, type Db } from './banco'

const NUMERADA = /^(\d+)_.*\.sql$/

export async function migrar(db: Db, pasta = 'migrations'): Promise<string[]> {
  await db.exec('CREATE TABLE IF NOT EXISTS _migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())')
  const feitas = new Set((await db.query<{ name: string }>('SELECT name FROM _migrations')).map((r) => r.name))
  // The first stage has no SQL yet: no folder, nothing to apply.
  const arquivos = (existsSync(pasta) ? readdirSync(pasta) : [])
    .filter((f) => NUMERADA.test(f))
    .sort((a, b) => Number(NUMERADA.exec(a)![1]) - Number(NUMERADA.exec(b)![1]) || a.localeCompare(b))
  const aplicadas: string[] = []
  for (const nome of arquivos) {
    if (feitas.has(nome)) continue
    try {
      await db.transaction(async (tx) => {
        await tx.exec(readFileSync(pasta + '/' + nome, 'utf8'))
        await tx.query('INSERT INTO _migrations (name) VALUES ($1)', [nome])
      })
    } catch (err) {
      throw new Error('A migração ' + nome + ' falhou: ' + (err as Error).message, { cause: err })
    }
    aplicadas.push(nome)
  }
  return aplicadas
}

// bun run migrar
if (import.meta.main) {
  const banco = await abrirBanco()
  const aplicadas = await migrar(banco)
  console.log(aplicadas.length ? 'Migrações aplicadas: ' + aplicadas.join(', ') : 'Nada a migrar.')
  await banco.close()
}
`

/** loja: the webhook course's test store ships too (src/infra/loja.ts); other courses' env has only db. */
export const servidor = (
  loja: boolean,
) => String.raw`// bun start: migrates, then serves the app from src/index.ts. Hono and fetch puro are both { fetch(req, env) }.
import type { Env } from '../env'
import app from '../index'
import { abrirBanco } from './banco'
${loja ? "import { WEBHOOK_SEGREDO, receptor } from './loja'\n" : ''}import { migrar } from './migrar'

const banco = await abrirBanco()
const aplicadas = await migrar(banco)
if (aplicadas.length) console.log('Migrações aplicadas: ' + aplicadas.join(', '))

const porta = Number(process.env.PORT ?? 3000)
// Not a literal: a course whose Env has only db must still compile. The test store logs each delivery here, as in the game's Console.
const fora = { db: banco${loja ? ', fetch: receptor((nivel, texto) => console[nivel](texto)), WEBHOOK_SEGREDO' : ''} }
const env: Env = fora
const servidor = Bun.serve({ fetch: (req: Request) => (app as { fetch(req: Request, env: Env): Response | Promise<Response> }).fetch(req, env), port: porta })
console.log('Ouvindo em http://localhost:' + porta)

for (const sinal of ['SIGINT', 'SIGTERM']) {
  process.on(sinal, () => {
    void servidor.stop()
    void banco.close().finally(() => process.exit(0))
  })
}
`

export const suporte = (
  loja: boolean,
) => String.raw`// Runs the acceptance cases of the stages (from the Gargalo) against src/index.ts and an in-memory Postgres (PGlite).
import { PGlite } from '@electric-sql/pglite'
import type { Env } from '../src/env'
import app from '../src/index'
import { pgliteBanco, type Banco, type Db } from '../src/infra/banco'
${loja ? "import { WEBHOOK_SEGREDO, receptor } from '../src/infra/loja'\n" : ''}import { migrar } from '../src/infra/migrar'

export interface Pedido {
  method?: string
  path: string
  headers?: Record<string, string>
  body?: unknown
}
export interface Passo {
  request: Pedido
  /** headers: a list accepts any of its values. absent: keys the body must not have, at any depth. maxQueries: the most queries the request may make. */
  expect?: { status: number; headers?: Record<string, string | string[]>; body?: unknown; absent?: string[]; maxQueries?: number }
  /** Name to where its value is in the response: status, header.<name> or body.<path>. Later steps use it as {{name}}. */
  save?: Record<string, string>
}
export interface Caso {
  name: string
  requests: Passo[]
  /** One request after the other; otherwise they run together. */
  sequential?: boolean
  db?: { sql: string; params?: unknown[]; rows?: unknown[] }
  /** What the API announced to the school's webhook, in order. */
  avisos?: unknown[]
}
interface Resposta {
  status: number
  headers: Record<string, string>
  body: unknown
  /** Queries the request made, transactions included. */
  consultas: number
}

export async function abrirBanco(): Promise<Banco> {
  return pgliteBanco(await PGlite.create())
}

/** Empty database, the migrations, then the stage's seed. */
export async function preparar(banco: Banco, seed?: string) {
  await banco.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public')
  await migrar(banco)
  if (seed) await banco.exec(seed)
}

/** Fails the test with this message, in any test runner. */
function confere(ok: unknown, mensagem: string): void {
  if (!ok) throw new Error(mensagem)
}

/** Objects match when every expected key matches; arrays and values match exactly. */
export function casa(esperado: unknown, recebido: unknown): boolean {
  if (Array.isArray(esperado)) return Array.isArray(recebido) && recebido.length === esperado.length && esperado.every((e, i) => casa(e, recebido[i]))
  if (esperado !== null && typeof esperado === 'object') {
    if (recebido === null || typeof recebido !== 'object') return false
    return Object.entries(esperado).every(([k, v]) => casa(v, (recebido as Record<string, unknown>)[k]))
  }
  return Object.is(esperado, recebido)
}

function preencher<T>(valor: T, vars: Record<string, unknown>): T {
  if (typeof valor === 'string') {
    const inteiro = /^\{\{(\w+)\}\}$/.exec(valor)
    if (inteiro && inteiro[1] in vars) return vars[inteiro[1]] as T
    return valor.replace(/\{\{(\w+)\}\}/g, (m, nome: string) => (nome in vars ? String(vars[nome]) : m)) as T
  }
  if (Array.isArray(valor)) return valor.map((v) => preencher(v, vars)) as T
  if (valor !== null && typeof valor === 'object') return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, preencher(v, vars)])) as T
  return valor
}

/** The first key of the value that is one of these (in any case), at any depth; undefined when there is none. */
function chaveProibida(valor: unknown, chaves: string[]): string | undefined {
  if (Array.isArray(valor)) return valor.map((v) => chaveProibida(v, chaves)).find(Boolean)
  if (valor === null || typeof valor !== 'object') return undefined
  for (const [k, v] of Object.entries(valor)) {
    if (chaves.some((c) => c.toLowerCase() === k.toLowerCase())) return k
    const dentro = chaveProibida(v, chaves)
    if (dentro) return dentro
  }
  return undefined
}

/** The database one request sees: the same one, counting its queries. */
function contando(db: Db, conta: { consultas: number }): Db {
  return {
    query: <T>(sql: string, params?: unknown[]) => {
      conta.consultas++
      return db.query<T>(sql, params)
    },
    exec: (sql) => db.exec(sql),
    transaction: (fn) => db.transaction((tx) => fn(contando(tx, conta))),
  }
}

function escolher(res: Resposta, de: string): unknown {
  if (de === 'status') return res.status
  if (de.startsWith('header.')) return res.headers[de.slice(7).toLowerCase()]
  return de
    .split('.')
    .slice(1)
    .reduce<unknown>((v, chave) => (v !== null && typeof v === 'object' ? (v as Record<string, unknown>)[chave] : undefined), res.body)
}

async function chamar(banco: Banco, pedido: Pedido, avisos: unknown[]): Promise<Resposta> {
  const headers = new Headers(pedido.headers)
  if (pedido.body !== undefined && !headers.has('content-type')) headers.set('content-type', 'application/json')
  const req = new Request(new URL(pedido.path, 'http://localhost'), { method: pedido.method ?? 'GET', headers, body: pedido.body === undefined ? undefined : JSON.stringify(pedido.body) })
  const conta = { consultas: 0 }
  const fora = { db: contando(banco, conta)${loja ? ', fetch: receptor(undefined, undefined, avisos), WEBHOOK_SEGREDO' : ''} }
  const env: Env = fora
  const res = await (app as { fetch(req: Request, env: Env): Response | Promise<Response> }).fetch(req, env)
  const texto = await res.text()
  let body: unknown = texto
  try {
    body = JSON.parse(texto)
  } catch {
    // Not JSON: the text is the body.
  }
  return { status: res.status, headers: Object.fromEntries(res.headers), body, consultas: conta.consultas }
}

export async function rodar(banco: Banco, caso: Caso) {
  const vars: Record<string, unknown> = {}
  const avisos: unknown[] = []
  const juntas = caso.sequential ? undefined : await Promise.all(caso.requests.map((p) => chamar(banco, p.request, avisos)))
  for (const [i, passo] of caso.requests.entries()) {
    const res = juntas ? juntas[i] : await chamar(banco, preencher(passo.request, vars), avisos)
    const esperado = passo.expect && preencher(passo.expect, vars)
    if (esperado) {
      const onde = 'Requisição ' + (i + 1) + ' (' + (passo.request.method ?? 'GET') + ' ' + passo.request.path + '): '
      confere(res.status === esperado.status, onde + 'status ' + res.status + ', esperado ' + esperado.status + '. Corpo: ' + JSON.stringify(res.body))
      for (const [nome, valor] of Object.entries(esperado.headers ?? {})) {
        const veio = res.headers[nome.toLowerCase()] ?? null
        confere([valor].flat().includes(veio as string), onde + 'cabeçalho ' + nome + ' ' + JSON.stringify(veio) + ', esperado ' + JSON.stringify(valor))
      }
      if (esperado.body !== undefined) confere(casa(esperado.body, res.body), onde + 'corpo diferente do esperado. Esperado ' + JSON.stringify(esperado.body) + ', recebido ' + JSON.stringify(res.body))
      const vazou = esperado.absent && chaveProibida(res.body, esperado.absent)
      confere(!vazou, onde + 'a resposta traz o campo ' + vazou + ', que não pode sair')
      if (esperado.maxQueries !== undefined) confere(res.consultas <= esperado.maxQueries, onde + res.consultas + ' consultas ao banco, no máximo ' + esperado.maxQueries)
    }
    for (const [nome, de] of Object.entries(passo.save ?? {})) {
      const valor = escolher(res, de)
      confere(valor !== undefined, 'a resposta não tem ' + de + ' (para {{' + nome + '}})')
      vars[nome] = valor
    }
  }
  if (caso.db) {
    const linhas = await banco.query(caso.db.sql, preencher(caso.db.params, vars))
    if (caso.db.rows !== undefined) confere(casa(caso.db.rows, linhas), 'estado do banco diferente do esperado: ' + JSON.stringify(linhas))
  }
  if (caso.avisos) confere(casa(caso.avisos, avisos), 'avisos diferentes do esperado. Esperado ' + JSON.stringify(caso.avisos) + ', recebido ' + JSON.stringify(avisos))
}
`

// The player's code (src/, minus the kit's src/infra/) gets no Bun types: the judge runs it in a browser worker, where
// Request, Response and fetch exist and process, fs, Buffer and Bun do not. The kit's runtime and the tests run on Bun.
export const TSCONFIG = `{
  "files": [],
  "references": [{ "path": "./tsconfig.src.json" }, { "path": "./tsconfig.bun.json" }]
}
`

const COMPILER = `"target": "ES2023",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2023", "DOM", "DOM.Iterable"],
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "resolveJsonModule": true`

export const TSCONFIG_SRC = `{
  "compilerOptions": {
    ${COMPILER},
    "types": []
  },
  "include": ["src"],
  "exclude": ["src/infra"]
}
`

export const TSCONFIG_BUN = `{
  "compilerOptions": {
    ${COMPILER},
    "types": ["bun"]
  },
  "include": ["src/infra", "tests"]
}
`

/** bun run test runs it first: an import the judge refuses fails here, with file, line and reason, before any test. */
export const conferir = (
  packages: string[],
) => String.raw`// bun run conferir: the imports the Gargalo's judge accepts. Packages: ${packages.join(', ')}; project files with ./ or ../.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const PERMITIDOS = new Set(${JSON.stringify(packages)})

function arquivos(pasta: string): string[] {
  return readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
    const caminho = join(pasta, e.name).replaceAll('\\', '/')
    if (e.isDirectory()) return caminho === 'src/infra' ? [] : arquivos(caminho)
    return caminho.endsWith('.ts') ? [caminho] : []
  })
}

const problemas: string[] = []
for (const arquivo of arquivos('src')) {
  readFileSync(arquivo, 'utf8')
    .split('\n')
    .forEach((linha, i) => {
      for (const m of linha.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
        const nome = m[1]
        if (nome.startsWith('./') || nome.startsWith('../') || PERMITIDOS.has(nome)) continue
        problemas.push(${'`'}${'$'}{arquivo}:${'$'}{i + 1}: import "${'$'}{nome}" não é permitido no Gargalo. Pacotes permitidos: ${'$'}{[...PERMITIDOS].join(', ')}; arquivos do projeto com ./ ou ../.${'`'})
      }
    })
}
if (problemas.length) {
  console.error(problemas.join('\n'))
  process.exit(1)
}
`

export const COMPOSE = `# bun run banco  (docker compose up -d)
services:
  postgres:
    image: postgres:17
    environment:
      POSTGRES_USER: gargalo
      POSTGRES_PASSWORD: gargalo
      POSTGRES_DB: gargalo
    ports:
      - '5432:5432'
    volumes:
      - dados:/var/lib/postgresql/data
volumes:
  dados:
`

export const ENV_EXAMPLE = `# Copie para .env para usar o Postgres do Docker (bun run banco); o Bun lê o .env sozinho. Sem ele, o banco fica na pasta .dados.
DATABASE_URL=postgres://gargalo:gargalo@localhost:5432/gargalo
PORT=3000
`

export const GITIGNORE = `node_modules
.dados
.env
`
