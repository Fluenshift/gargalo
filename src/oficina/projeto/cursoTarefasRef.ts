// Reference solutions of the "Lista de tarefas" course (#245, #246): the whole project after each delivery, in Hono and in plain fetch.
// Player-facing, so the code and its comments are in Portuguese. Until delivery 4 the queries live in src/index.ts; from delivery 5
// they sit behind RepositorioDeTarefas, and src/index.ts exports criarApp(deps) (spec: curso-lista-de-tarefas.md, owner's decision 3).

import { ERROS } from './cursoFundamentosRef'
import type { Framework } from './project'
import { blank } from './project'
import { ESCOLA } from './receptor'

const COLUNAS = 'id, titulo, concluida, criada_em AS "criadaEm"'
const NAO_ENCONTRADA = "erro(404, 'Tarefa não encontrada.')"
const TITULO_INVALIDO = "erro(400, 'O título tem de 1 a 120 caracteres.')"
const EDICAO_INVALIDA = "erro(400, 'Mande titulo, concluida ou os dois; o título tem de 1 a 120 caracteres.')"
const FILTRO_INVALIDO = "erro(400, 'O filtro concluida aceita true ou false.')"

const MIGRACAO = `-- Uma tarefa nasce pendente e guarda quando foi criada (RN-2): os dois valores vêm do DEFAULT.
CREATE TABLE tarefas (
  id serial PRIMARY KEY,
  titulo text NOT NULL,
  concluida boolean NOT NULL DEFAULT false,
  criada_em timestamptz NOT NULL DEFAULT now()
);
`

const MIGRACAO_ALUNO = `-- RN-5: cada tarefa tem um dono. As que já existiam ficam com um aluno vazio, que nenhum X-Aluno alcança.
ALTER TABLE tarefas ADD COLUMN aluno text NOT NULL DEFAULT '';
`

const LER_TITULO = `
// RN-1: o título, sem os espaços das pontas, tem de 1 a 120 caracteres.
function lerTitulo(corpo: unknown): string | undefined {
  if (typeof corpo !== 'object' || corpo === null) return undefined
  const { titulo } = corpo as Record<string, unknown>
  if (typeof titulo !== 'string') return undefined
  const limpo = titulo.trim()
  return limpo.length >= 1 && limpo.length <= 120 ? limpo : undefined
}
`

const LER_ID = `
// RN-3: um id que não é um inteiro positivo é uma tarefa que não existe, e não um erro do banco.
function lerId(texto: string): number | undefined {
  const id = Number(texto)
  return Number.isInteger(id) && id > 0 ? id : undefined
}
`

/** Delivery 4: every error in problem+json, from the one function every route already calls. */
const ERROS_PROBLEM = `// Todo erro da API sai em problem+json (RFC 9457): type, title e status, com o Content-Type do formato.
export function erro(status: number, mensagem: string): Response {
  return Response.json({ type: 'about:blank', title: mensagem, status }, { status, headers: { 'Content-Type': 'application/problem+json' } })
}
`

const VALIDACAO = `import { z } from 'zod'

// RN-1: o título, sem os espaços das pontas, tem de 1 a 120 caracteres.
const titulo = z.string().trim().min(1).max(120)

// O corpo de POST /tarefas.
export const NovaTarefa = z.object({ titulo })

// O corpo de PATCH /tarefas/:id: titulo, concluida ou os dois. Um corpo sem nenhum dos dois não muda nada, e é um erro.
export const Edicao = z
  .object({ titulo: titulo.optional(), concluida: z.boolean().optional() })
  .refine((e) => e.titulo !== undefined || e.concluida !== undefined)

// RN-7: ?concluida= aceita true ou false; sem ele, a lista vem inteira.
export const Filtro = z.enum(['true', 'false']).optional()
`

const REPOSITORIO = `import type { Env } from '../env'

// Uma tarefa como a API responde.
export interface Tarefa {
  id: number
  titulo: string
  concluida: boolean
  criadaEm: Date
}

// O que um PATCH muda: o que não veio fica como está.
export interface Mudanca {
  titulo?: string
  concluida?: boolean
}

// O que as rotas sabem fazer com as tarefas de um aluno, sem saber onde elas ficam.
export interface RepositorioDeTarefas {
  listar(aluno: string, concluida?: boolean): Promise<Tarefa[]>
  criar(aluno: string, titulo: string): Promise<Tarefa>
  buscar(aluno: string, id: number): Promise<Tarefa | undefined>
  editar(aluno: string, id: number, mudanca: Mudanca): Promise<Tarefa | undefined>
  apagar(aluno: string, id: number): Promise<boolean>
}

// As tarefas no Postgres. RN-5: toda consulta filtra pelo aluno, e a tarefa de outro aluno não aparece, como se não existisse.
export function repositorioNoBanco(db: Env['db']): RepositorioDeTarefas {
  return {
    listar: (aluno, concluida) =>
      concluida === undefined
        ? db.query<Tarefa>('SELECT ${COLUNAS} FROM tarefas WHERE aluno = $1 ORDER BY id DESC', [aluno])
        : db.query<Tarefa>('SELECT ${COLUNAS} FROM tarefas WHERE aluno = $1 AND concluida = $2 ORDER BY id DESC', [aluno, concluida]),
    async criar(aluno, titulo) {
      const [tarefa] = await db.query<Tarefa>('INSERT INTO tarefas (aluno, titulo) VALUES ($1, $2) RETURNING ${COLUNAS}', [aluno, titulo])
      return tarefa
    },
    async buscar(aluno, id) {
      const [tarefa] = await db.query<Tarefa>('SELECT ${COLUNAS} FROM tarefas WHERE id = $1 AND aluno = $2', [id, aluno])
      return tarefa
    },
    async editar(aluno, id, mudanca) {
      // O que não veio vai como null, e o COALESCE fica com o valor atual.
      const [tarefa] = await db.query<Tarefa>(
        'UPDATE tarefas SET titulo = COALESCE($3, titulo), concluida = COALESCE($4, concluida) WHERE id = $1 AND aluno = $2 RETURNING ${COLUNAS}',
        [id, aluno, mudanca.titulo ?? null, mudanca.concluida ?? null],
      )
      return tarefa
    },
    async apagar(aluno, id) {
      const apagadas = await db.query('DELETE FROM tarefas WHERE id = $1 AND aluno = $2 RETURNING id', [id, aluno])
      return apagadas.length > 0
    },
  }
}
`

/** Delivery 6: the Env gains the game's fetch, which reaches the school app. */
const ENV_ESCOLA = `// O que o jogo entrega para a sua API.
export interface Env {
  // O banco Postgres (no Hono, c.env.db).
  db: {
    query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>
    transaction<R>(fn: (tx: Env['db']) => Promise<R>): Promise<R>
  }
  // O fetch da internet é bloqueado no jogo. Este tem o mesmo formato e alcança o app da escola, em ${ESCOLA}.
  fetch(url: string, init?: RequestInit): Promise<Response>
}
`

const AVISOS = `import type { Env } from './env'
import type { Tarefa } from './tarefas/repositorio'

// O que as rotas sabem fazer quando uma tarefa é concluída, sem saber para onde o aviso vai.
export interface Avisador {
  tarefaConcluida(aluno: string, tarefa: Tarefa): Promise<void>
}

// RN-8: o aviso vai por webhook, um POST com o aluno e a tarefa no endereço que o app da escola deu.
export function avisadorDaEscola(enviar: Env['fetch']): Avisador {
  return {
    async tarefaConcluida(aluno, tarefa) {
      await enviar('${ESCOLA}/avisos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aluno, tarefa }),
      })
    },
  }
}
`

// --- Hono, entregas 1 a 4: o app e as consultas no src/index.ts ---

const honoTopo = (entrega: number) => `import { Hono } from 'hono'
import type { Env } from './env'
${entrega >= 2 ? "import { erro } from './erros'\n" : ''}${entrega >= 4 ? "import { Edicao, Filtro, NovaTarefa } from './validacao'\n" : ''}
const app = new Hono<{ Bindings: Env }>()

// A saúde pergunta ao banco: se ele não responde, a rota cai junto.
app.get('/saude', async (c) => {
  await c.env.db.query('SELECT 1')
  return c.json({ status: 'ok' })
})
`

const HONO_CRIAR_LISTAR = `${LER_TITULO}
app.post('/tarefas', async (c) => {
  // Um corpo que não é JSON vira null, e lerTitulo recusa.
  const titulo = lerTitulo(await c.req.json().catch(() => null))
  if (!titulo) return ${TITULO_INVALIDO}
  // RN-2: concluida e criada_em vêm do valor padrão da tabela, nunca do corpo.
  const [tarefa] = await c.env.db.query('INSERT INTO tarefas (titulo) VALUES ($1) RETURNING ${COLUNAS}', [titulo])
  return c.json(tarefa, 201)
})

// RN-7: da mais nova para a mais antiga.
app.get('/tarefas', async (c) => c.json(await c.env.db.query('SELECT ${COLUNAS} FROM tarefas ORDER BY id DESC')))
`

const honoUmaTarefa = (patch: string) => `${LER_ID}
app.get('/tarefas/:id', async (c) => {
  const id = lerId(c.req.param('id'))
  if (!id) return ${NAO_ENCONTRADA}
  const [tarefa] = await c.env.db.query('SELECT ${COLUNAS} FROM tarefas WHERE id = $1', [id])
  if (!tarefa) return ${NAO_ENCONTRADA}
  return c.json(tarefa)
})

app.patch('/tarefas/:id', async (c) => {
  const id = lerId(c.req.param('id'))
  if (!id) return ${NAO_ENCONTRADA}
${patch}  // RN-6: concluir de novo grava o mesmo valor, e a tarefa volta como está.
  const [tarefa] = await c.env.db.query(
    'UPDATE tarefas SET titulo = COALESCE($2, titulo), concluida = COALESCE($3, concluida) WHERE id = $1 RETURNING ${COLUNAS}',
    [id, titulo, concluida],
  )
  if (!tarefa) return ${NAO_ENCONTRADA}
  return c.json(tarefa)
})

app.delete('/tarefas/:id', async (c) => {
  const id = lerId(c.req.param('id'))
  if (!id) return ${NAO_ENCONTRADA}
  const apagadas = await c.env.db.query('DELETE FROM tarefas WHERE id = $1 RETURNING id', [id])
  if (!apagadas.length) return ${NAO_ENCONTRADA}
  // 204: deu certo, e a resposta não tem corpo.
  return c.body(null, 204)
})
`

const PATCH_A_MAO = `  const corpo = (await c.req.json().catch(() => null)) ?? {}
  // Só muda o que veio: o que não veio vai como null, e o COALESCE fica com o valor atual.
  const titulo = corpo.titulo === undefined ? null : lerTitulo(corpo)
  if (titulo === undefined) return ${TITULO_INVALIDO}
  const concluida = typeof corpo.concluida === 'boolean' ? corpo.concluida : null
`

const patchZod = (req: string, indent: string) => `${indent}const lido = Edicao.safeParse(await ${req}.json().catch(() => null))
${indent}if (!lido.success) return ${EDICAO_INVALIDA}
${indent}// Só muda o que veio: o que não veio vai como null, e o COALESCE fica com o valor atual.
${indent}const { titulo = null, concluida = null } = lido.data
`

const HONO_VALIDAR = `
app.post('/tarefas', async (c) => {
  // safeParse confere o corpo com o esquema; um corpo que não é JSON vira null e não passa.
  const lido = NovaTarefa.safeParse(await c.req.json().catch(() => null))
  if (!lido.success) return ${TITULO_INVALIDO}
  const [tarefa] = await c.env.db.query('INSERT INTO tarefas (titulo) VALUES ($1) RETURNING ${COLUNAS}', [lido.data.titulo])
  return c.json(tarefa, 201)
})

// RN-7: da mais nova para a mais antiga, e ?concluida=true|false filtra.
app.get('/tarefas', async (c) => {
  const filtro = Filtro.safeParse(c.req.query('concluida'))
  if (!filtro.success) return ${FILTRO_INVALIDO}
  if (filtro.data === undefined) return c.json(await c.env.db.query('SELECT ${COLUNAS} FROM tarefas ORDER BY id DESC'))
  return c.json(await c.env.db.query('SELECT ${COLUNAS} FROM tarefas WHERE concluida = $1 ORDER BY id DESC', [filtro.data === 'true']))
})
`

const honoAntes = (entrega: number) =>
  honoTopo(entrega) +
  (entrega === 2 || entrega === 3 ? HONO_CRIAR_LISTAR : '') +
  (entrega === 3 ? honoUmaTarefa(PATCH_A_MAO) : '') +
  (entrega === 4 ? HONO_VALIDAR + honoUmaTarefa(patchZod('c.req', '  ')) : '') +
  '\nexport default app\n'

// --- Hono, entregas 5 e 6: criarApp(deps), e as rotas só com o que recebem ---

const patchComAviso = (avisar: boolean, indent: string, json: string) =>
  avisar
    ? `${indent}const antes = await deps.tarefas.buscar(aluno, id)
${indent}if (!antes) return ${NAO_ENCONTRADA}
${indent}const tarefa = await deps.tarefas.editar(aluno, id, lido.data)
${indent}if (!tarefa) return ${NAO_ENCONTRADA}
${indent}// RN-8 e RN-6: avisa só quando a tarefa passa de pendente a concluída.
${indent}if (!antes.concluida && tarefa.concluida) await deps.avisador.tarefaConcluida(aluno, tarefa)
${indent}return ${json}
`
    : `${indent}const tarefa = await deps.tarefas.editar(aluno, id, lido.data)
${indent}if (!tarefa) return ${NAO_ENCONTRADA}
${indent}return ${json}
`

const dependencias = (avisar: boolean) => `
// O que as rotas usam: interfaces, e não o banco direto. Quem monta o app escolhe as implementações.
export interface Dependencias {
  tarefas: RepositorioDeTarefas
${avisar ? '  avisador: Avisador\n' : ''}}
`

const montar = (avisar: boolean, env: string) =>
  `criarApp({ tarefas: repositorioNoBanco(${env}.db)${avisar ? `, avisador: avisadorDaEscola(${env}.fetch)` : ''} })`

const honoComDeps = (avisar: boolean) => `import { Hono } from 'hono'
${avisar ? "import { avisadorDaEscola, type Avisador } from './avisos'\n" : ''}import type { Env } from './env'
import { erro } from './erros'
import { repositorioNoBanco, type RepositorioDeTarefas } from './tarefas/repositorio'
import { Edicao, Filtro, NovaTarefa } from './validacao'
${dependencias(avisar)}${LER_ID}
export function criarApp(deps: Dependencias) {
  const app = new Hono<{ Bindings: Env; Variables: { aluno: string } }>()

  // A saúde pergunta ao banco: se ele não responde, a rota cai junto.
  app.get('/saude', async (c) => {
    await c.env.db.query('SELECT 1')
    return c.json({ status: 'ok' })
  })

  // RN-4: toda rota de tarefas sabe quem é o aluno, pelo cabeçalho X-Aluno; sem ele, 401.
  app.use('/tarefas/*', async (c, next) => {
    const aluno = c.req.header('X-Aluno')?.trim()
    if (!aluno) return erro(401, 'Diga quem é o aluno no cabeçalho X-Aluno.')
    c.set('aluno', aluno)
    await next()
  })

  app.post('/tarefas', async (c) => {
    const lido = NovaTarefa.safeParse(await c.req.json().catch(() => null))
    if (!lido.success) return ${TITULO_INVALIDO}
    return c.json(await deps.tarefas.criar(c.get('aluno'), lido.data.titulo), 201)
  })

  // RN-7: da mais nova para a mais antiga, e ?concluida=true|false filtra.
  app.get('/tarefas', async (c) => {
    const filtro = Filtro.safeParse(c.req.query('concluida'))
    if (!filtro.success) return ${FILTRO_INVALIDO}
    const concluida = filtro.data === undefined ? undefined : filtro.data === 'true'
    return c.json(await deps.tarefas.listar(c.get('aluno'), concluida))
  })

  // RN-5: a tarefa de outro aluno responde 404, como se não existisse.
  app.get('/tarefas/:id', async (c) => {
    const id = lerId(c.req.param('id'))
    const tarefa = id && (await deps.tarefas.buscar(c.get('aluno'), id))
    if (!tarefa) return ${NAO_ENCONTRADA}
    return c.json(tarefa)
  })

  app.patch('/tarefas/:id', async (c) => {
    const aluno = c.get('aluno')
    const id = lerId(c.req.param('id'))
    if (!id) return ${NAO_ENCONTRADA}
    const lido = Edicao.safeParse(await c.req.json().catch(() => null))
    if (!lido.success) return ${EDICAO_INVALIDA}
${patchComAviso(avisar, '    ', 'c.json(tarefa)')}  })

  app.delete('/tarefas/:id', async (c) => {
    const id = lerId(c.req.param('id'))
    if (!id || !(await deps.tarefas.apagar(c.get('aluno'), id))) return ${NAO_ENCONTRADA}
    return c.body(null, 204)
  })

  return app
}

// O app de verdade: a cada requisição, monta as implementações com o que o env traz.
export default {
  fetch: (req: Request, env: Env) => ${montar(avisar, 'env')}.fetch(req, env),
}
`

// --- fetch puro, entregas 1 a 4 ---

const FETCH_CRIAR_LISTAR = `    if (req.method === 'POST' && pathname === '/tarefas') {
      // Um corpo que não é JSON vira null, e lerTitulo recusa.
      const titulo = lerTitulo(await req.json().catch(() => null))
      if (!titulo) return ${TITULO_INVALIDO}
      // RN-2: concluida e criada_em vêm do valor padrão da tabela, nunca do corpo.
      const [tarefa] = await env.db.query('INSERT INTO tarefas (titulo) VALUES ($1) RETURNING ${COLUNAS}', [titulo])
      return Response.json(tarefa, { status: 201 })
    }
    // RN-7: da mais nova para a mais antiga.
    if (req.method === 'GET' && pathname === '/tarefas') return Response.json(await env.db.query('SELECT ${COLUNAS} FROM tarefas ORDER BY id DESC'))
`

const FETCH_VALIDAR = `    if (req.method === 'POST' && pathname === '/tarefas') {
      // safeParse confere o corpo com o esquema; um corpo que não é JSON vira null e não passa.
      const lido = NovaTarefa.safeParse(await req.json().catch(() => null))
      if (!lido.success) return ${TITULO_INVALIDO}
      const [tarefa] = await env.db.query('INSERT INTO tarefas (titulo) VALUES ($1) RETURNING ${COLUNAS}', [lido.data.titulo])
      return Response.json(tarefa, { status: 201 })
    }
    // RN-7: da mais nova para a mais antiga, e ?concluida=true|false filtra. Sem o parâmetro, get devolve null, e o Filtro espera undefined.
    if (req.method === 'GET' && pathname === '/tarefas') {
      const filtro = Filtro.safeParse(searchParams.get('concluida') ?? undefined)
      if (!filtro.success) return ${FILTRO_INVALIDO}
      if (filtro.data === undefined) return Response.json(await env.db.query('SELECT ${COLUNAS} FROM tarefas ORDER BY id DESC'))
      return Response.json(await env.db.query('SELECT ${COLUNAS} FROM tarefas WHERE concluida = $1 ORDER BY id DESC', [filtro.data === 'true']))
    }
`

const fetchUmaTarefa = (patch: string) => `    // '/tarefas/7'.split('/') é ['', 'tarefas', '7']: o terceiro pedaço é o id, ainda como texto.
    const [, recurso, texto] = pathname.split('/')
    if (recurso === 'tarefas' && texto !== undefined) {
      const id = lerId(texto)
      if (!id) return ${NAO_ENCONTRADA}
      if (req.method === 'GET') {
        const [tarefa] = await env.db.query('SELECT ${COLUNAS} FROM tarefas WHERE id = $1', [id])
        return tarefa ? Response.json(tarefa) : ${NAO_ENCONTRADA}
      }
      if (req.method === 'PATCH') {
${patch}        // RN-6: concluir de novo grava o mesmo valor, e a tarefa volta como está.
        const [tarefa] = await env.db.query(
          'UPDATE tarefas SET titulo = COALESCE($2, titulo), concluida = COALESCE($3, concluida) WHERE id = $1 RETURNING ${COLUNAS}',
          [id, titulo, concluida],
        )
        return tarefa ? Response.json(tarefa) : ${NAO_ENCONTRADA}
      }
      if (req.method === 'DELETE') {
        const apagadas = await env.db.query('DELETE FROM tarefas WHERE id = $1 RETURNING id', [id])
        if (!apagadas.length) return ${NAO_ENCONTRADA}
        // 204: deu certo, e a resposta não tem corpo.
        return new Response(null, { status: 204 })
      }
    }
`

const FETCH_PATCH_A_MAO = `        const corpo = (await req.json().catch(() => null)) ?? {}
        // Só muda o que veio: o que não veio vai como null, e o COALESCE fica com o valor atual.
        const titulo = corpo.titulo === undefined ? null : lerTitulo(corpo)
        if (titulo === undefined) return ${TITULO_INVALIDO}
        const concluida = typeof corpo.concluida === 'boolean' ? corpo.concluida : null
`

const fetchAntes = (entrega: number) => `import type { Env } from './env'
${entrega >= 2 ? "import { erro } from './erros'\n" : ''}${entrega >= 4 ? "import { Edicao, Filtro, NovaTarefa } from './validacao'\n" : ''}${entrega === 2 || entrega === 3 ? LER_TITULO : ''}${entrega >= 3 ? LER_ID : ''}
export default {
  // env.db é o banco que o jogo entrega.
  async fetch(req: Request, env: Env): Promise<Response> {
    const { pathname${entrega >= 4 ? ', searchParams' : ''} } = new URL(req.url)
    // A saúde pergunta ao banco: se ele não responde, a rota cai junto.
    if (req.method === 'GET' && pathname === '/saude') {
      await env.db.query('SELECT 1')
      return Response.json({ status: 'ok' })
    }
${entrega === 2 || entrega === 3 ? FETCH_CRIAR_LISTAR : ''}${entrega === 4 ? FETCH_VALIDAR : ''}${entrega === 3 ? fetchUmaTarefa(FETCH_PATCH_A_MAO) : ''}${entrega === 4 ? fetchUmaTarefa(patchZod('req', '        ')) : ''}    return ${entrega >= 2 ? "erro(404, 'Rota não encontrada.')" : "new Response('Não encontrado', { status: 404 })"}
  },
}
`

// --- fetch puro, entregas 5 e 6 ---

const fetchComDeps = (avisar: boolean) => `${avisar ? "import { avisadorDaEscola, type Avisador } from './avisos'\n" : ''}import type { Env } from './env'
import { erro } from './erros'
import { repositorioNoBanco, type RepositorioDeTarefas } from './tarefas/repositorio'
import { Edicao, Filtro, NovaTarefa } from './validacao'
${dependencias(avisar)}${LER_ID}
export function criarApp(deps: Dependencias) {
  return {
    async fetch(req: Request, env: Env): Promise<Response> {
      const { pathname, searchParams } = new URL(req.url)
      // A saúde pergunta ao banco: se ele não responde, a rota cai junto.
      if (req.method === 'GET' && pathname === '/saude') {
        await env.db.query('SELECT 1')
        return Response.json({ status: 'ok' })
      }
      const [, recurso, texto] = pathname.split('/')
      if (recurso !== 'tarefas') return erro(404, 'Rota não encontrada.')
      // RN-4: toda rota de tarefas sabe quem é o aluno, pelo cabeçalho X-Aluno; sem ele, 401.
      const aluno = req.headers.get('X-Aluno')?.trim()
      if (!aluno) return erro(401, 'Diga quem é o aluno no cabeçalho X-Aluno.')
      if (texto === undefined) {
        if (req.method === 'POST') {
          const lido = NovaTarefa.safeParse(await req.json().catch(() => null))
          if (!lido.success) return ${TITULO_INVALIDO}
          return Response.json(await deps.tarefas.criar(aluno, lido.data.titulo), { status: 201 })
        }
        // RN-7: da mais nova para a mais antiga, e ?concluida=true|false filtra.
        if (req.method === 'GET') {
          const filtro = Filtro.safeParse(searchParams.get('concluida') ?? undefined)
          if (!filtro.success) return ${FILTRO_INVALIDO}
          const concluida = filtro.data === undefined ? undefined : filtro.data === 'true'
          return Response.json(await deps.tarefas.listar(aluno, concluida))
        }
        return erro(404, 'Rota não encontrada.')
      }
      // RN-5: a tarefa de outro aluno responde 404, como se não existisse.
      const id = lerId(texto)
      if (!id) return ${NAO_ENCONTRADA}
      if (req.method === 'GET') {
        const tarefa = await deps.tarefas.buscar(aluno, id)
        return tarefa ? Response.json(tarefa) : ${NAO_ENCONTRADA}
      }
      if (req.method === 'PATCH') {
        const lido = Edicao.safeParse(await req.json().catch(() => null))
        if (!lido.success) return ${EDICAO_INVALIDA}
${patchComAviso(avisar, '        ', 'Response.json(tarefa)')}      }
      if (req.method === 'DELETE') {
        if (!(await deps.tarefas.apagar(aluno, id))) return ${NAO_ENCONTRADA}
        return new Response(null, { status: 204 })
      }
      return erro(404, 'Rota não encontrada.')
    },
  }
}

// O app de verdade: a cada requisição, monta as implementações com o que o env traz.
export default {
  fetch: (req: Request, env: Env) => ${montar(avisar, 'env')}.fetch(req, env),
}
`

const INDEX: Record<Framework, (entrega: number) => string> = {
  hono: (e) => (e >= 5 ? honoComDeps(e >= 6) : honoAntes(e)),
  fetch: (e) => (e >= 5 ? fetchComDeps(e >= 6) : fetchAntes(e)),
}

/** The whole project after delivery `entrega` (1 to 6). */
export function referencia(framework: Framework, entrega: number): Record<string, string> {
  return {
    ...blank('ref', framework).files,
    'src/index.ts': INDEX[framework](entrega),
    ...(entrega >= 2 && { 'migrations/001_tarefas.sql': MIGRACAO, 'src/erros.ts': entrega >= 4 ? ERROS_PROBLEM : ERROS }),
    ...(entrega >= 4 && { 'src/validacao.ts': VALIDACAO }),
    ...(entrega >= 5 && { 'migrations/002_aluno.sql': MIGRACAO_ALUNO, 'src/tarefas/repositorio.ts': REPOSITORIO }),
    ...(entrega >= 6 && { 'src/env.ts': ENV_ESCOLA, 'src/avisos.ts': AVISOS }),
  }
}
