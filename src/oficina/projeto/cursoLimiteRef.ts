// Reference solutions of the "Rate limit" project course: the whole project after each stage, in Hono and in plain fetch.
// The bucket (src/limite.ts, src/db/baldes.ts) is the same in both; only the route and the index differ.
// The guided steps show these same files as the code to type, so the reference is what a player who types every step ends with.

import { HTTP } from './cursoBancoRef'
import type { Framework } from './project'

const lines = (...parts: string[]) => parts.join('\n') + '\n'

const ENV = `export interface Env {
  db: {
    query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>
    transaction<R>(fn: (tx: Env['db']) => Promise<R>): Promise<R>
  }
}
`

const BALDES_SQL = String.raw`CREATE TABLE baldes (
  cliente text PRIMARY KEY, -- a chave que o cliente manda em X-Api-Key
  fichas double precision NOT NULL, -- quantas fichas sobraram (pode ser fração)
  atualizado_em timestamptz NOT NULL -- quando o balde foi contado pela última vez
);
`

const dbBaldes = (stage: number) => String.raw`import type { Env } from '../env'

type Db = Env['db']

export interface Balde {
  fichas: number
  atualizado_em: Date
}

// Cliente novo ganha um balde cheio; se o balde já existe, nada muda.
export async function garantirBalde(db: Db, cliente: string, fichas: number, agora: Date): Promise<void> {
  await db.query('INSERT INTO baldes (cliente, fichas, atualizado_em) VALUES ($1, $2, $3) ON CONFLICT (cliente) DO NOTHING', [cliente, fichas, agora])
}

${
  stage >= 2
    ? `// FOR UPDATE trava a linha até o fim da transação: outra requisição do mesmo cliente espera aqui.
export async function lerBalde(db: Db, cliente: string): Promise<Balde> {
  const [balde] = await db.query<Balde>('SELECT fichas, atualizado_em FROM baldes WHERE cliente = $1 FOR UPDATE', [cliente])`
    : `export async function lerBalde(db: Db, cliente: string): Promise<Balde> {
  const [balde] = await db.query<Balde>('SELECT fichas, atualizado_em FROM baldes WHERE cliente = $1', [cliente])`
}
  return balde
}

export async function salvarBalde(db: Db, cliente: string, fichas: number, agora: Date): Promise<void> {
  await db.query('UPDATE baldes SET fichas = $2, atualizado_em = $3 WHERE cliente = $1', [cliente, fichas, agora])
}
`

const GASTAR_CORPO = String.raw`  const agora = new Date()
  await garantirBalde(db, cliente, CAPACIDADE, agora)
  const balde = await lerBalde(db, cliente)
  // Reabastece pelo tempo que passou desde a última conta, sem passar da capacidade.
  const segundos = (agora.getTime() - balde.atualizado_em.getTime()) / 1000
  const fichas = Math.min(CAPACIDADE, balde.fichas + segundos / SEGUNDOS_POR_FICHA)
  // Menos de uma ficha inteira: diga quantos segundos faltam para a próxima.
  if (fichas < 1) return Math.ceil((1 - fichas) * SEGUNDOS_POR_FICHA)
  await salvarBalde(db, cliente, fichas - 1, agora)
  return 0`

const gastar = (stage: number) =>
  stage >= 2
    ? String.raw`
// Quantos segundos o cliente precisa esperar; 0 quando a requisição passa e gasta uma ficha.
// Tudo numa transação: duas requisições do mesmo cliente não leem o mesmo balde ao mesmo tempo.
export async function gastarFicha(db: Env['db'], cliente: string): Promise<number> {
  return db.transaction(async (tx) => {
${GASTAR_CORPO.replace(/\bdb\b/g, 'tx').replace(/^/gm, '  ')}
  })
}
`
    : String.raw`
// Quantos segundos o cliente precisa esperar; 0 quando a requisição passa e gasta uma ficha.
export async function gastarFicha(db: Env['db'], cliente: string): Promise<number> {
${GASTAR_CORPO}
}
`

const LIMITAR = String.raw`
// Undefined quando a requisição pode seguir; senão, a resposta 429 pronta.
export async function limitar(db: Env['db'], req: Request): Promise<Response | undefined> {
  // O cliente se identifica pela chave de API, no cabeçalho X-Api-Key.
  const cliente = req.headers.get('X-Api-Key')
  if (!cliente) throw new ErroHttp(401, 'Chave ausente', 'Envie o cabeçalho X-Api-Key.')
  const espera = await gastarFicha(db, cliente)
  if (espera === 0) return undefined
  const resposta = problema(429, 'Muitas requisições', 'Espere ' + espera + ' segundos e tente de novo.')
  // Retry-After: em quantos segundos vale tentar de novo.
  resposta.headers.set('Retry-After', String(espera))
  return resposta
}
`

/** src/limite.ts after `stage`; `comLimitar` false is the step before limitar is typed. */
export const limite = (stage: number, comLimitar = true) =>
  lines(
    "import { garantirBalde, lerBalde, salvarBalde } from './db/baldes'",
    "import type { Env } from './env'",
    ...(comLimitar ? ["import { ErroHttp, problema } from './http'"] : []),
  ) +
  String.raw`
// Cada cliente tem um balde de 5 fichas, e cada requisição gasta uma.
export const CAPACIDADE = 5
// Uma ficha volta a cada 12 segundos: 5 requisições por minuto, em média.
export const SEGUNDOS_POR_FICHA = 12
` +
  gastar(stage) +
  (comLimitar ? LIMITAR : '')

/** What GET /frase answers when the client still has a token. */
export const FRASE = { frase: 'Devagar se vai ao longe.' }

const HONO_FRASE = String.raw`import { Hono } from 'hono'
import type { Env } from '../env'
import { limitar } from '../limite'

export const frase = new Hono<{ Bindings: Env }>()

frase.get('/', async (c) => {
  // Primeira linha: sem ficha no balde, responde o 429 e para aqui.
  const bloqueio = await limitar(c.env.db, c.req.raw)
  if (bloqueio) return bloqueio
  return c.json({ frase: 'Devagar se vai ao longe.' })
})
`

const FETCH_FRASE = String.raw`import type { Env } from '../env'
import { problema } from '../http'
import { limitar } from '../limite'

export async function frase(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'GET') return problema(405, 'Método não permitido')
  // Primeira linha: sem ficha no balde, responde o 429 e para aqui.
  const bloqueio = await limitar(env.db, req)
  if (bloqueio) return bloqueio
  return Response.json({ frase: 'Devagar se vai ao longe.' })
}
`

const HONO_INDEX = String.raw`import { Hono } from 'hono'
import type { Env } from './env'
import { deErro, problema } from './http'
import { frase } from './routes/frase'

const app = new Hono<{ Bindings: Env }>()

app.route('/frase', frase)

// Caminho sem dono: 404 em problem+json.
app.notFound(() => problema(404, 'Rota não encontrada'))
// Todo erro lançado (o ErroHttp 401 da chave ausente, um bug) passa pelo deErro.
app.onError(deErro)

export default app
`

const FETCH_INDEX = String.raw`import type { Env } from './env'
import { deErro, problema } from './http'
import { frase } from './routes/frase'

type Rota = (req: Request, env: Env) => Promise<Response>

// Recurso -> função: '/frase' chama frase.
const rotas: Record<string, Rota> = { frase }

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const [, recurso] = new URL(req.url).pathname.split('/')
    if (!Object.hasOwn(rotas, recurso)) return problema(404, 'Rota não encontrada')
    try {
      return await rotas[recurso](req, env)
    } catch (err) {
      return deErro(err) // o ErroHttp 401 vira a resposta 401; o resto vira 500
    }
  },
}
`

/** The whole project after stage (1 or 2). */
export function referencia(framework: Framework, stage: number): Record<string, string> {
  const hono = framework === 'hono'
  return {
    'src/index.ts': hono ? HONO_INDEX : FETCH_INDEX,
    'src/env.ts': ENV,
    'src/http.ts': HTTP,
    'src/limite.ts': limite(stage),
    'src/db/baldes.ts': dbBaldes(stage),
    'src/routes/frase.ts': hono ? HONO_FRASE : FETCH_FRASE,
    'migrations/001_baldes.sql': BALDES_SQL,
  }
}
