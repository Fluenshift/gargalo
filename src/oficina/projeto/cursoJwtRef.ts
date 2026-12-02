// Reference solutions of the "Auth com JWT" project course: the whole project after each stage, in Hono and in plain fetch.
// Both share the database layer and the routes' logic; src/auth.ts signs with hono/jwt in Hono and with crypto.subtle in fetch.
// The guided steps show these same files as the code to type, so the reference is what a player who types every step ends with.

import { HTTP } from './cursoBancoRef'
import type { Framework } from './project'

const lines = (...parts: (string | false)[]) => parts.filter((p) => p !== false).join('\n') + '\n'

const ENV = `export interface Env {
  db: {
    query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>
    transaction<R>(fn: (tx: Env['db']) => Promise<R>): Promise<R>
  }
}
`

/** Given with the course, like src/http.ts: the orders course teaches the hash; this one is about tokens. */
export const SENHA = String.raw`// Pronto para usar: o curso do E-commerce ensina como este hash funciona.
const texto = new TextEncoder()
const hex = (bytes: ArrayBuffer | Uint8Array) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')

// PBKDF2: um hash lento de propósito, para dificultar adivinhar a senha por força bruta.
async function derivar(senha: string, sal: Uint8Array): Promise<string> {
  const chave = await crypto.subtle.importKey('raw', texto.encode(senha), 'PBKDF2', false, ['deriveBits'])
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: 100_000 }, chave, 256))
}

/** Confere a senha digitada com o "sal:hash" guardado no banco. */
export async function confereSenha(senha: string, guardado: string): Promise<boolean> {
  const [salHex, hash] = guardado.split(':')
  const sal = Uint8Array.from((salHex.match(/../g) ?? []).map((par) => parseInt(par, 16)))
  return (await derivar(senha, sal)) === hash
}
`

/** The user the migration creates, so the dev database has someone to log in as. */
export const ANA = { email: 'ana@exemplo.com', senha: 'senha-da-ana' }

const USUARIOS_SQL = String.raw`CREATE TABLE usuarios (
  id serial PRIMARY KEY,
  email text NOT NULL UNIQUE, -- o banco recusa um e-mail repetido
  senha_hash text NOT NULL -- só "sal:hash"; a senha nunca é gravada
);

-- Uma usuária para testar o login: ana@exemplo.com, senha senha-da-ana.
INSERT INTO usuarios (email, senha_hash) VALUES (
  'ana@exemplo.com',
  'eb51d62cf0e399aeb61797b1d8495309:ea2270413994977e80b6b430b83e238ad7e28374248292bd871b547ded3ad21b'
);
`

const REFRESH_SQL = String.raw`CREATE TABLE refresh_tokens (
  token text PRIMARY KEY, -- o valor aleatório que o cliente guarda
  usuario_id int NOT NULL REFERENCES usuarios (id), -- de quem é
  expira_em timestamptz NOT NULL -- até quando vale
);
`

const dbUsuarios = (stage: number) =>
  String.raw`import type { Env } from '../env'

type Db = Env['db']

export interface Credenciais {
  id: number
  senha_hash: string
}

// Só o login lê o senha_hash: nenhuma resposta da API o devolve.
export async function buscarCredenciais(db: Db, email: string): Promise<Credenciais | undefined> {
  const [usuario] = await db.query<Credenciais>('SELECT id, senha_hash FROM usuarios WHERE email = $1', [email])
  return usuario
}
` +
  (stage >= 2
    ? String.raw`
export interface Usuario {
  id: number
  email: string
}

// O que GET /eu mostra: id e email, nunca o hash.
export async function buscarUsuario(db: Db, id: number): Promise<Usuario | undefined> {
  const [usuario] = await db.query<Usuario>('SELECT id, email FROM usuarios WHERE id = $1', [id])
  return usuario
}
`
    : '')

const DB_REFRESH = String.raw`import type { Env } from '../env'

type Db = Env['db']

// Um valor aleatório, impossível de adivinhar, que vale 7 dias.
export async function guardarRefresh(db: Db, usuarioId: number): Promise<string> {
  const token = crypto.randomUUID()
  await db.query("INSERT INTO refresh_tokens (token, usuario_id, expira_em) VALUES ($1, $2, now() + interval '7 days')", [token, usuarioId])
  return token
}

// Usar é apagar: DELETE ... RETURNING remove a linha e diz de quem ela era, numa consulta só.
// Token usado, vencido ou inventado não acha linha: devolve undefined.
export async function consumirRefresh(db: Db, token: string): Promise<number | undefined> {
  const [linha] = await db.query<{ usuario_id: number }>(
    'DELETE FROM refresh_tokens WHERE token = $1 AND expira_em > now() RETURNING usuario_id',
    [token],
  )
  return linha?.usuario_id
}
`

// --- src/auth.ts: the token half differs by framework; emitirTokens is the same. ---

const SEGREDO = String.raw`// Em produção o segredo vem de uma variável de ambiente, nunca do código.
const SEGREDO = 'segredo-de-desenvolvimento'
// Curto de propósito, para você ver o token vencer. Em produção, uns 15 minutos.
export const ACESSO_SEGUNDOS = 60
`

const HONO_CRIAR = String.raw`
// Um JWT que diz quem é o usuário (sub) e até quando vale (exp).
export async function criarAccessToken(usuarioId: number): Promise<string> {
  // O JWT conta o tempo em segundos; Date.now() está em milissegundos.
  const exp = Math.floor(Date.now() / 1000) + ACESSO_SEGUNDOS
  return sign({ sub: String(usuarioId), exp }, SEGREDO, 'HS256')
}
`

const HONO_EXIGIR = String.raw`
// O id do usuário do token, ou ErroHttp 401.
export async function exigirLogin(req: Request): Promise<number> {
  // O cabeçalho vem como "Bearer <token>": separe no espaço.
  const [tipo, token] = (req.headers.get('Authorization') ?? '').split(' ')
  if (tipo !== 'Bearer' || !token) throw new ErroHttp(401, 'Não autenticado', 'Envie Authorization: Bearer <token>.')
  try {
    // verify confere a assinatura e o exp; 'HS256' é o único algoritmo aceito.
    const dados = await verify(token, SEGREDO, 'HS256')
    return Number(dados.sub)
  } catch (err) {
    // Quando o exp já passou, o erro do verify se chama JwtTokenExpired.
    if ((err as Error).name === 'JwtTokenExpired') throw new ErroHttp(401, 'Token expirado', 'O token venceu: peça outro.')
    throw new ErroHttp(401, 'Token inválido')
  }
}
`

const FETCH_CRIAR = String.raw`const texto = new TextEncoder()

// base64url: o base64 do JWT, com - e _ no lugar de + e /, e sem o = do fim.
const paraBase64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const json64 = (valor: unknown) => paraBase64url(texto.encode(JSON.stringify(valor)))

// A chave HMAC: só quem tem o SEGREDO sabe assinar e conferir.
const chave = () => crypto.subtle.importKey('raw', texto.encode(SEGREDO), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])

// Um JWT que diz quem é o usuário (sub) e até quando vale (exp).
export async function criarAccessToken(usuarioId: number): Promise<string> {
  // O JWT conta o tempo em segundos; Date.now() está em milissegundos.
  const exp = Math.floor(Date.now() / 1000) + ACESSO_SEGUNDOS
  const conteudo = json64({ alg: 'HS256', typ: 'JWT' }) + '.' + json64({ sub: String(usuarioId), exp })
  const assinatura = await crypto.subtle.sign('HMAC', await chave(), texto.encode(conteudo))
  return conteudo + '.' + paraBase64url(new Uint8Array(assinatura)) // cabeçalho.dados.assinatura
}
`

const FETCH_EXIGIR = String.raw`
// O caminho de volta: base64url para bytes.
const deBase64url = (parte: string) => Uint8Array.from(atob(parte.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

// O id do usuário do token, ou ErroHttp 401.
export async function exigirLogin(req: Request): Promise<number> {
  // O cabeçalho vem como "Bearer <token>": separe no espaço.
  const [tipo, token] = (req.headers.get('Authorization') ?? '').split(' ')
  if (tipo !== 'Bearer' || !token) throw new ErroHttp(401, 'Não autenticado', 'Envie Authorization: Bearer <token>.')
  const [cabecalho, dados, assinatura] = token.split('.')
  let sessao: { sub: string; exp: number }
  try {
    // Refaça a conta: a assinatura bate com "cabeçalho.dados"?
    const confere = await crypto.subtle.verify('HMAC', await chave(), deBase64url(assinatura), texto.encode(cabecalho + '.' + dados))
    if (!confere) throw new Error('assinatura não confere')
    sessao = JSON.parse(new TextDecoder().decode(deBase64url(dados)))
  } catch {
    // Assinatura errada, base64 quebrado ou JSON inválido: tudo é token inválido.
    throw new ErroHttp(401, 'Token inválido')
  }
  // exp em segundos; Date.now() em milissegundos.
  if (!(sessao.exp > Date.now() / 1000)) throw new ErroHttp(401, 'Token expirado', 'O token venceu: peça outro.')
  return Number(sessao.sub)
}
`

const emitir = (stage: number) =>
  stage >= 3
    ? String.raw`
// A resposta do login e do refresh, com os nomes do OAuth 2.0: o par de tokens.
export async function emitirTokens(db: Env['db'], usuarioId: number) {
  return {
    access_token: await criarAccessToken(usuarioId),
    token_type: 'Bearer',
    expires_in: ACESSO_SEGUNDOS,
    refresh_token: await guardarRefresh(db, usuarioId), // novo a cada login e a cada refresh
  }
}
`
    : String.raw`
// A resposta do login, com os nomes do OAuth 2.0.
export async function emitirTokens(usuarioId: number) {
  return { access_token: await criarAccessToken(usuarioId), token_type: 'Bearer', expires_in: ACESSO_SEGUNDOS }
}
`

function auth(framework: Framework, stage: number): string {
  const hono = framework === 'hono'
  const imports = [
    hono && `import { ${stage >= 2 ? 'sign, verify' : 'sign'} } from 'hono/jwt'`,
    stage >= 3 && "import { guardarRefresh } from './db/refresh'",
    stage >= 3 && "import type { Env } from './env'",
    stage >= 2 && "import { ErroHttp } from './http'",
  ].filter((i) => i !== false)
  return (
    (imports.length ? imports.join('\n') + '\n\n' : '') +
    SEGREDO +
    (hono ? HONO_CRIAR : '\n' + FETCH_CRIAR) +
    (stage >= 2 ? (hono ? HONO_EXIGIR : FETCH_EXIGIR) : '') +
    emitir(stage)
  )
}

// --- Routes: the same logic; only how they read the request and answer differs. ---

const LER_CORPO = '(await c.req.json().catch(() => null)) ?? {}'

const honoLogin = (stage: number) => String.raw`import { Hono } from 'hono'
import { emitirTokens } from '../auth'
import { buscarCredenciais } from '../db/usuarios'
import type { Env } from '../env'
import { ErroHttp } from '../http'
import { confereSenha } from '../senha'

export const login = new Hono<{ Bindings: Env }>()

login.post('/', async (c) => {
  // Corpo que não é JSON vira {}, e a conferência abaixo responde 400.
  const { email, senha } = ${LER_CORPO}
  if (typeof email !== 'string' || typeof senha !== 'string') throw new ErroHttp(400, 'Dados inválidos', 'Envie email e senha.')
  const usuario = await buscarCredenciais(c.env.db, email)
  // A mesma resposta para e-mail desconhecido e senha errada: ninguém descobre quais e-mails existem.
  if (!usuario || !(await confereSenha(senha, usuario.senha_hash))) throw new ErroHttp(401, 'Credenciais inválidas', 'E-mail ou senha incorretos.')
  return c.json(await emitirTokens(${stage >= 3 ? 'c.env.db, ' : ''}usuario.id))
})
`

const fetchLogin = (stage: number) => String.raw`import { emitirTokens } from '../auth'
import { buscarCredenciais } from '../db/usuarios'
import type { Env } from '../env'
import { ErroHttp, problema } from '../http'
import { confereSenha } from '../senha'

export async function login(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'POST') return problema(405, 'Método não permitido')
  // Corpo que não é JSON vira {}, e a conferência abaixo responde 400.
  const { email, senha } = (await req.json().catch(() => null)) ?? {}
  if (typeof email !== 'string' || typeof senha !== 'string') throw new ErroHttp(400, 'Dados inválidos', 'Envie email e senha.')
  const usuario = await buscarCredenciais(env.db, email)
  // A mesma resposta para e-mail desconhecido e senha errada: ninguém descobre quais e-mails existem.
  if (!usuario || !(await confereSenha(senha, usuario.senha_hash))) throw new ErroHttp(401, 'Credenciais inválidas', 'E-mail ou senha incorretos.')
  return Response.json(await emitirTokens(${stage >= 3 ? 'env.db, ' : ''}usuario.id))
}
`

const HONO_EU = String.raw`import { Hono } from 'hono'
import { exigirLogin } from '../auth'
import { buscarUsuario } from '../db/usuarios'
import type { Env } from '../env'
import { ErroHttp } from '../http'

export const eu = new Hono<{ Bindings: Env }>()

eu.get('/', async (c) => {
  // Primeira linha de toda rota protegida: sem token válido, lança 401 e para aqui.
  const usuarioId = await exigirLogin(c.req.raw)
  const usuario = await buscarUsuario(c.env.db, usuarioId)
  if (!usuario) throw new ErroHttp(401, 'Token inválido', 'O usuário do token não existe mais.')
  return c.json(usuario)
})
`

const FETCH_EU = String.raw`import { exigirLogin } from '../auth'
import { buscarUsuario } from '../db/usuarios'
import type { Env } from '../env'
import { ErroHttp, problema } from '../http'

export async function eu(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'GET') return problema(405, 'Método não permitido')
  // Primeira linha de toda rota protegida: sem token válido, lança 401 e para aqui.
  const usuarioId = await exigirLogin(req)
  const usuario = await buscarUsuario(env.db, usuarioId)
  if (!usuario) throw new ErroHttp(401, 'Token inválido', 'O usuário do token não existe mais.')
  return Response.json(usuario)
}
`

const HONO_REFRESH = String.raw`import { Hono } from 'hono'
import { emitirTokens } from '../auth'
import { consumirRefresh } from '../db/refresh'
import type { Env } from '../env'
import { ErroHttp } from '../http'

export const refresh = new Hono<{ Bindings: Env }>()

refresh.post('/', async (c) => {
  const { refresh_token } = ${LER_CORPO}
  if (typeof refresh_token !== 'string') throw new ErroHttp(400, 'Dados inválidos', 'Envie refresh_token.')
  // Rotação: o refresh token usado é apagado aqui, e o par novo traz outro.
  const usuarioId = await consumirRefresh(c.env.db, refresh_token)
  if (usuarioId === undefined) throw new ErroHttp(401, 'Refresh token inválido', 'Faça login de novo.')
  return c.json(await emitirTokens(c.env.db, usuarioId))
})
`

const FETCH_REFRESH = String.raw`import { emitirTokens } from '../auth'
import { consumirRefresh } from '../db/refresh'
import type { Env } from '../env'
import { ErroHttp, problema } from '../http'

export async function refresh(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'POST') return problema(405, 'Método não permitido')
  const { refresh_token } = (await req.json().catch(() => null)) ?? {}
  if (typeof refresh_token !== 'string') throw new ErroHttp(400, 'Dados inválidos', 'Envie refresh_token.')
  // Rotação: o refresh token usado é apagado aqui, e o par novo traz outro.
  const usuarioId = await consumirRefresh(env.db, refresh_token)
  if (usuarioId === undefined) throw new ErroHttp(401, 'Refresh token inválido', 'Faça login de novo.')
  return Response.json(await emitirTokens(env.db, usuarioId))
}
`

const rotas = (stage: number) => ['login', ...(stage >= 2 ? ['eu'] : []), ...(stage >= 3 ? ['refresh'] : [])]

const honoIndex = (stage: number) =>
  lines(
    "import { Hono } from 'hono'",
    "import type { Env } from './env'",
    "import { deErro, problema } from './http'",
    ...rotas(stage).map((r) => `import { ${r} } from './routes/${r}'`),
  ) +
  String.raw`
const app = new Hono<{ Bindings: Env }>()

${rotas(stage)
  .map((r) => `app.route('/${r}', ${r})`)
  .join('\n')}

// Caminho sem dono: 404 em problem+json.
app.notFound(() => problema(404, 'Rota não encontrada'))
// Todo erro lançado (o ErroHttp 401 do login, um bug) passa pelo deErro.
app.onError(deErro)

export default app
`

const fetchIndex = (stage: number) =>
  lines("import type { Env } from './env'", "import { deErro, problema } from './http'", ...rotas(stage).map((r) => `import { ${r} } from './routes/${r}'`)) +
  String.raw`
type Rota = (req: Request, env: Env) => Promise<Response>

// Recurso -> função: '/login' chama login.
const rotas: Record<string, Rota> = { ${rotas(stage).join(', ')} }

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

/** The whole project after stage (1 to 3). */
export function referencia(framework: Framework, stage: number): Record<string, string> {
  const hono = framework === 'hono'
  const files: Record<string, string> = {
    'src/index.ts': hono ? honoIndex(stage) : fetchIndex(stage),
    'src/env.ts': ENV,
    'src/http.ts': HTTP,
    'src/senha.ts': SENHA,
    'src/auth.ts': auth(framework, stage),
    'src/db/usuarios.ts': dbUsuarios(stage),
    'src/routes/login.ts': hono ? honoLogin(stage) : fetchLogin(stage),
    'migrations/001_usuarios.sql': USUARIOS_SQL,
  }
  if (stage >= 2) files['src/routes/eu.ts'] = hono ? HONO_EU : FETCH_EU
  if (stage >= 3) {
    files['migrations/002_refresh_tokens.sql'] = REFRESH_SQL
    files['src/db/refresh.ts'] = DB_REFRESH
    files['src/routes/refresh.ts'] = hono ? HONO_REFRESH : FETCH_REFRESH
  }
  return files
}
