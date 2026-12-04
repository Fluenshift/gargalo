// Reference solutions of the "Webhooks" project course: the whole project after each stage, in Hono and in plain fetch.
// Everything but the routes and the index is the same in both frameworks.
// The guided steps show these same files as the code to type, so the reference is what a player who types every step ends with.

import { HTTP } from './cursoBancoRef'
import type { Framework } from './project'
import { LOJA } from './receptor'

/** Player-facing: what the game hands the API, the database plus the store's fetch and the shared secret. */
export const ENV = `// O que o jogo entrega para a sua API.
export interface Env {
  // O banco Postgres (no Hono, c.env.db).
  db: {
    query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>
    transaction<R>(fn: (tx: Env['db']) => Promise<R>): Promise<R>
  }
  // O fetch da internet é bloqueado no jogo. Este tem o mesmo formato e só alcança a loja de teste, em ${LOJA}:
  // /webhooks aceita toda entrega assinada, /instavel recusa as duas primeiras tentativas, /fora-do-ar sempre falha.
  fetch(url: string, init?: RequestInit): Promise<Response>
  // O segredo que você e a loja combinaram: os dois assinam com ele, e a loja confere.
  WEBHOOK_SEGREDO: string
}
`

const WEBHOOKS_SQL = String.raw`CREATE TABLE pagamentos (
  id serial PRIMARY KEY,
  valor_centavos int NOT NULL CHECK (valor_centavos > 0),
  url_notificacao text NOT NULL -- para onde avisar que o pagamento foi aprovado
);

-- A fila de avisos: cada linha é um webhook a entregar.
CREATE TABLE entregas (
  id serial PRIMARY KEY,
  url text NOT NULL,
  corpo text NOT NULL, -- o JSON exato que vai ser assinado e enviado
  status text NOT NULL DEFAULT 'pendente', -- pendente, entregue ou falhou
  tentativas int NOT NULL DEFAULT 0,
  proxima_em timestamptz NOT NULL DEFAULT now() -- quando tentar de novo
);
`

const CRIAR = String.raw`import type { Env } from '../env'

type Db = Env['db']

export interface Pagamento {
  id: number
  valor_centavos: number
}

// O pagamento e o aviso dele entram juntos: ou os dois ficam gravados, ou nenhum.
export async function criarPagamento(db: Db, valor_centavos: number, url_notificacao: string): Promise<Pagamento> {
  return db.transaction(async (tx) => {
    const [pagamento] = await tx.query<Pagamento>(
      'INSERT INTO pagamentos (valor_centavos, url_notificacao) VALUES ($1, $2) RETURNING id, valor_centavos',
      [valor_centavos, url_notificacao],
    )
    const evento = { tipo: 'pagamento.aprovado', pagamento }
    await tx.query('INSERT INTO entregas (url, corpo) VALUES ($1, $2)', [url_notificacao, JSON.stringify(evento)])
    return pagamento
  })
}
`

const FILA = String.raw`
export interface Entrega {
  id: number
  url: string
  corpo: string
  tentativas: number
}

// As entregas pendentes cuja hora já chegou, das mais antigas para as mais novas.
export async function entregasVencidas(db: Db): Promise<Entrega[]> {
  return db.query<Entrega>(
    "SELECT id, url, corpo, tentativas FROM entregas WHERE status = 'pendente' AND proxima_em <= now() ORDER BY id LIMIT 10",
  )
}

export async function marcarEntregue(db: Db, id: number): Promise<void> {
  await db.query("UPDATE entregas SET status = 'entregue', tentativas = tentativas + 1 WHERE id = $1", [id])
}

export async function marcarFalhou(db: Db, id: number): Promise<void> {
  await db.query("UPDATE entregas SET status = 'falhou', tentativas = tentativas + 1 WHERE id = $1", [id])
}
`

const REAGENDAR = String.raw`
// Conta a tentativa e marca a próxima para daqui a alguns segundos.
export async function reagendar(db: Db, id: number, segundos: number): Promise<void> {
  await db.query('UPDATE entregas SET tentativas = tentativas + 1, proxima_em = now() + make_interval(secs => $2) WHERE id = $1', [id, segundos])
}
`

const dbEntregas = (stage: number) => CRIAR + (stage >= 2 ? FILA : '') + (stage >= 3 ? REAGENDAR : '')

const ASSINATURA = String.raw`// HMAC-SHA256 do corpo com o segredo, em hexadecimal. A loja faz a mesma conta com o mesmo segredo:
// se der igual, o aviso veio de você e ninguém mexeu no corpo no caminho.
export async function assinar(segredo: string, corpo: string): Promise<string> {
  const texto = new TextEncoder()
  const chave = await crypto.subtle.importKey('raw', texto.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const assinatura = await crypto.subtle.sign('HMAC', chave, texto.encode(corpo))
  // Cada byte vira dois dígitos hexadecimais.
  return [...new Uint8Array(assinatura)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
`

const ENVIAR = String.raw`import { assinar } from './assinatura'
import { entregasVencidas, marcarEntregue, marcarFalhou, type Entrega } from './db/entregas'
import type { Env } from './env'

// Manda uma entrega para a loja; true quando ela respondeu 2xx.
async function enviar(env: Env, entrega: Entrega): Promise<boolean> {
  const assinatura = await assinar(env.WEBHOOK_SEGREDO, entrega.corpo)
  const resposta = await env.fetch(entrega.url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      // O id deixa a loja reconhecer um aviso repetido.
      'X-Webhook-Id': String(entrega.id),
      'X-Webhook-Signature': 'sha256=' + assinatura,
    },
    body: entrega.corpo,
  })
  return resposta.ok
}
`

const PROCESSAR = String.raw`
export async function processarEntregas(env: Env): Promise<{ entregues: number; falharam: number }> {
  const resultado = { entregues: 0, falharam: 0 }
  for (const entrega of await entregasVencidas(env.db)) {
    if (await enviar(env, entrega)) {
      await marcarEntregue(env.db, entrega.id)
      resultado.entregues++
    } else {
      await marcarFalhou(env.db, entrega.id)
      resultado.falharam++
    }
  }
  return resultado
}
`

const PROCESSAR_COM_BACKOFF = String.raw`
// Na 5ª falha, desiste.
export const MAX_TENTATIVAS = 5

export async function processarEntregas(env: Env): Promise<{ entregues: number; falharam: number }> {
  const resultado = { entregues: 0, falharam: 0 }
  for (const entrega of await entregasVencidas(env.db)) {
    // Sem rede, o fetch lança um erro: conta como uma tentativa que falhou.
    if (await enviar(env, entrega).catch(() => false)) {
      await marcarEntregue(env.db, entrega.id)
      resultado.entregues++
      continue
    }
    resultado.falharam++
    const tentativas = entrega.tentativas + 1
    if (tentativas >= MAX_TENTATIVAS) await marcarFalhou(env.db, entrega.id)
    // Backoff exponencial: espera 2, 4, 8, 16 segundos, o dobro a cada falha.
    else await reagendar(env.db, entrega.id, 2 ** tentativas)
  }
  return resultado
}
`

const webhooks = (stage: number) =>
  stage >= 3 ? ENVIAR.replace('marcarFalhou, type Entrega', 'marcarFalhou, reagendar, type Entrega') + PROCESSAR_COM_BACKOFF : ENVIAR + PROCESSAR

/** Player-facing and ready-made: reading the body is not what this course teaches. */
export const PAGAMENTO = String.raw`import { ErroHttp } from './http'

export interface NovoPagamento {
  valor_centavos: number
  url_notificacao: string
}

// Confere o corpo antes de gravar: um valor inteiro maior que zero e uma URL https para avisar.
export async function lerPagamento(req: Request): Promise<NovoPagamento> {
  const dados = (await req.json().catch(() => null)) ?? {}
  const valorOk = Number.isInteger(dados.valor_centavos) && dados.valor_centavos > 0 && dados.valor_centavos <= 2147483647
  const urlOk = typeof dados.url_notificacao === 'string' && dados.url_notificacao.startsWith('https://')
  if (!valorOk || !urlOk) throw new ErroHttp(400, 'Dados inválidos', 'Envie valor_centavos (inteiro maior que 0) e url_notificacao (https://…).')
  return { valor_centavos: dados.valor_centavos, url_notificacao: dados.url_notificacao }
}
`

const HONO_PAGAMENTOS = String.raw`import { Hono } from 'hono'
import { criarPagamento } from '../db/entregas'
import type { Env } from '../env'
import { lerPagamento } from '../pagamento'

export const pagamentos = new Hono<{ Bindings: Env }>()

pagamentos.post('/', async (c) => {
  const { valor_centavos, url_notificacao } = await lerPagamento(c.req.raw)
  // Grava o pagamento e põe o aviso na fila; quem entrega é POST /entregas/processar.
  const pagamento = await criarPagamento(c.env.db, valor_centavos, url_notificacao)
  return c.json(pagamento, 201)
})
`

const FETCH_PAGAMENTOS = String.raw`import { criarPagamento } from '../db/entregas'
import type { Env } from '../env'
import { problema } from '../http'
import { lerPagamento } from '../pagamento'

export async function pagamentos(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'POST') return problema(405, 'Método não permitido')
  const { valor_centavos, url_notificacao } = await lerPagamento(req)
  // Grava o pagamento e põe o aviso na fila; quem entrega é POST /entregas/processar.
  const pagamento = await criarPagamento(env.db, valor_centavos, url_notificacao)
  return Response.json(pagamento, { status: 201 })
}
`

const HONO_ENTREGAS = String.raw`import { Hono } from 'hono'
import type { Env } from '../env'
import { processarEntregas } from '../webhooks'

export const entregas = new Hono<{ Bindings: Env }>()

// Em produção, um agendador (cron) chama isto a cada poucos segundos; no jogo, quem chama é você.
entregas.post('/processar', async (c) => c.json(await processarEntregas(c.env)))
`

const FETCH_ENTREGAS = String.raw`import type { Env } from '../env'
import { problema } from '../http'
import { processarEntregas } from '../webhooks'

// Em produção, um agendador (cron) chama isto a cada poucos segundos; no jogo, quem chama é você.
export async function entregas(req: Request, env: Env, acao?: string): Promise<Response> {
  if (req.method !== 'POST' || acao !== 'processar') return problema(404, 'Rota não encontrada')
  return Response.json(await processarEntregas(env))
}
`

const honoIndex = (stage: number) => String.raw`import { Hono } from 'hono'
import type { Env } from './env'
import { deErro, problema } from './http'
${stage >= 2 ? "import { entregas } from './routes/entregas'\n" : ''}import { pagamentos } from './routes/pagamentos'

const app = new Hono<{ Bindings: Env }>()

app.route('/pagamentos', pagamentos)
${stage >= 2 ? "app.route('/entregas', entregas)\n" : ''}
// Caminho sem dono: 404 em problem+json.
app.notFound(() => problema(404, 'Rota não encontrada'))
// Todo erro lançado (o ErroHttp 400 dos dados inválidos, um bug) passa pelo deErro.
app.onError(deErro)

export default app
`

const fetchIndex = (stage: number) => String.raw`import type { Env } from './env'
import { deErro, problema } from './http'
${stage >= 2 ? "import { entregas } from './routes/entregas'\n" : ''}import { pagamentos } from './routes/pagamentos'

type Rota = (req: Request, env: Env, acao?: string) => Promise<Response>

// Recurso -> função: '/pagamentos' chama pagamentos.
const rotas: Record<string, Rota> = { ${stage >= 2 ? 'pagamentos, entregas' : 'pagamentos'} }

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const [, recurso, acao] = new URL(req.url).pathname.split('/')
    if (!Object.hasOwn(rotas, recurso)) return problema(404, 'Rota não encontrada')
    try {
      return await rotas[recurso](req, env, acao)
    } catch (err) {
      return deErro(err) // o ErroHttp 400 vira a resposta 400; o resto vira 500
    }
  },
}
`

/** The whole project after stage (1 to 3). */
export function referencia(framework: Framework, stage: number): Record<string, string> {
  const hono = framework === 'hono'
  return {
    'src/index.ts': hono ? honoIndex(stage) : fetchIndex(stage),
    'src/env.ts': ENV,
    'src/http.ts': HTTP,
    'src/pagamento.ts': PAGAMENTO,
    'src/db/entregas.ts': dbEntregas(stage),
    'src/routes/pagamentos.ts': hono ? HONO_PAGAMENTOS : FETCH_PAGAMENTOS,
    'migrations/001_webhooks.sql': WEBHOOKS_SQL,
    ...(stage >= 2 && {
      'src/assinatura.ts': ASSINATURA,
      'src/webhooks.ts': webhooks(stage),
      'src/routes/entregas.ts': hono ? HONO_ENTREGAS : FETCH_ENTREGAS,
    }),
  }
}
