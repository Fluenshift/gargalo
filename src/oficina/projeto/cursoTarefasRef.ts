// Reference solutions of the "Lista de tarefas" course (#245): the whole project after each delivery, in Hono and in plain fetch.
// Player-facing, so the code and its comments are in Portuguese. Until delivery 5 the queries live in src/index.ts (spec: curso-lista-de-tarefas.md).

import { ERROS } from './cursoFundamentosRef'
import type { Framework } from './project'
import { blank } from './project'

const COLUNAS = 'id, titulo, concluida, criada_em AS "criadaEm"'

const MIGRACAO = `-- Uma tarefa nasce pendente e guarda quando foi criada (RN-2): os dois valores vêm do DEFAULT.
CREATE TABLE tarefas (
  id serial PRIMARY KEY,
  titulo text NOT NULL,
  concluida boolean NOT NULL DEFAULT false,
  criada_em timestamptz NOT NULL DEFAULT now()
);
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

// --- Hono ---

const honoTopo = (entrega: number) => `import { Hono } from 'hono'
import type { Env } from './env'
${entrega >= 2 ? "import { erro } from './erros'\n" : ''}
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
  if (!titulo) return erro(400, 'O título tem de 1 a 120 caracteres.')
  // RN-2: concluida e criada_em vêm do valor padrão da tabela, nunca do corpo.
  const [tarefa] = await c.env.db.query('INSERT INTO tarefas (titulo) VALUES ($1) RETURNING ${COLUNAS}', [titulo])
  return c.json(tarefa, 201)
})

// RN-7: da mais nova para a mais antiga.
app.get('/tarefas', async (c) => c.json(await c.env.db.query('SELECT ${COLUNAS} FROM tarefas ORDER BY id DESC')))
`

const HONO_UMA_TAREFA = `${LER_ID}
app.get('/tarefas/:id', async (c) => {
  const id = lerId(c.req.param('id'))
  if (!id) return erro(404, 'Tarefa não encontrada.')
  const [tarefa] = await c.env.db.query('SELECT ${COLUNAS} FROM tarefas WHERE id = $1', [id])
  if (!tarefa) return erro(404, 'Tarefa não encontrada.')
  return c.json(tarefa)
})

app.patch('/tarefas/:id', async (c) => {
  const id = lerId(c.req.param('id'))
  if (!id) return erro(404, 'Tarefa não encontrada.')
  const corpo = (await c.req.json().catch(() => null)) ?? {}
  // Só muda o que veio: o que não veio vai como null, e o COALESCE fica com o valor atual.
  const titulo = corpo.titulo === undefined ? null : lerTitulo(corpo)
  if (titulo === undefined) return erro(400, 'O título tem de 1 a 120 caracteres.')
  const concluida = typeof corpo.concluida === 'boolean' ? corpo.concluida : null
  // RN-6: concluir de novo grava o mesmo valor, e a tarefa volta como está.
  const [tarefa] = await c.env.db.query(
    'UPDATE tarefas SET titulo = COALESCE($2, titulo), concluida = COALESCE($3, concluida) WHERE id = $1 RETURNING ${COLUNAS}',
    [id, titulo, concluida],
  )
  if (!tarefa) return erro(404, 'Tarefa não encontrada.')
  return c.json(tarefa)
})

app.delete('/tarefas/:id', async (c) => {
  const id = lerId(c.req.param('id'))
  if (!id) return erro(404, 'Tarefa não encontrada.')
  const apagadas = await c.env.db.query('DELETE FROM tarefas WHERE id = $1 RETURNING id', [id])
  if (!apagadas.length) return erro(404, 'Tarefa não encontrada.')
  // 204: deu certo, e a resposta não tem corpo.
  return c.body(null, 204)
})
`

const hono = (entrega: number) => honoTopo(entrega) + (entrega >= 2 ? HONO_CRIAR_LISTAR : '') + (entrega >= 3 ? HONO_UMA_TAREFA : '') + '\nexport default app\n'

// --- fetch puro ---

const FETCH_CRIAR_LISTAR = `    if (req.method === 'POST' && pathname === '/tarefas') {
      // Um corpo que não é JSON vira null, e lerTitulo recusa.
      const titulo = lerTitulo(await req.json().catch(() => null))
      if (!titulo) return erro(400, 'O título tem de 1 a 120 caracteres.')
      // RN-2: concluida e criada_em vêm do valor padrão da tabela, nunca do corpo.
      const [tarefa] = await env.db.query('INSERT INTO tarefas (titulo) VALUES ($1) RETURNING ${COLUNAS}', [titulo])
      return Response.json(tarefa, { status: 201 })
    }
    // RN-7: da mais nova para a mais antiga.
    if (req.method === 'GET' && pathname === '/tarefas') return Response.json(await env.db.query('SELECT ${COLUNAS} FROM tarefas ORDER BY id DESC'))
`

const FETCH_UMA_TAREFA = `    // '/tarefas/7'.split('/') é ['', 'tarefas', '7']: o terceiro pedaço é o id, ainda como texto.
    const [, recurso, texto] = pathname.split('/')
    if (recurso === 'tarefas' && texto !== undefined) {
      const id = lerId(texto)
      if (!id) return erro(404, 'Tarefa não encontrada.')
      if (req.method === 'GET') {
        const [tarefa] = await env.db.query('SELECT ${COLUNAS} FROM tarefas WHERE id = $1', [id])
        return tarefa ? Response.json(tarefa) : erro(404, 'Tarefa não encontrada.')
      }
      if (req.method === 'PATCH') {
        const corpo = (await req.json().catch(() => null)) ?? {}
        // Só muda o que veio: o que não veio vai como null, e o COALESCE fica com o valor atual.
        const titulo = corpo.titulo === undefined ? null : lerTitulo(corpo)
        if (titulo === undefined) return erro(400, 'O título tem de 1 a 120 caracteres.')
        const concluida = typeof corpo.concluida === 'boolean' ? corpo.concluida : null
        // RN-6: concluir de novo grava o mesmo valor, e a tarefa volta como está.
        const [tarefa] = await env.db.query(
          'UPDATE tarefas SET titulo = COALESCE($2, titulo), concluida = COALESCE($3, concluida) WHERE id = $1 RETURNING ${COLUNAS}',
          [id, titulo, concluida],
        )
        return tarefa ? Response.json(tarefa) : erro(404, 'Tarefa não encontrada.')
      }
      if (req.method === 'DELETE') {
        const apagadas = await env.db.query('DELETE FROM tarefas WHERE id = $1 RETURNING id', [id])
        if (!apagadas.length) return erro(404, 'Tarefa não encontrada.')
        // 204: deu certo, e a resposta não tem corpo.
        return new Response(null, { status: 204 })
      }
    }
`

const fetchPuro = (entrega: number) => `import type { Env } from './env'
${entrega >= 2 ? "import { erro } from './erros'\n" : ''}${entrega >= 2 ? LER_TITULO : ''}${entrega >= 3 ? LER_ID : ''}
export default {
  // env.db é o banco que o jogo entrega.
  async fetch(req: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(req.url)
    // A saúde pergunta ao banco: se ele não responde, a rota cai junto.
    if (req.method === 'GET' && pathname === '/saude') {
      await env.db.query('SELECT 1')
      return Response.json({ status: 'ok' })
    }
${entrega >= 2 ? FETCH_CRIAR_LISTAR : ''}${entrega >= 3 ? FETCH_UMA_TAREFA : ''}    return ${entrega >= 2 ? "erro(404, 'Rota não encontrada.')" : "new Response('Não encontrado', { status: 404 })"}
  },
}
`

const INDEX: Record<Framework, (entrega: number) => string> = { hono, fetch: fetchPuro }

/** The whole project after delivery `entrega` (1 to 3). */
export function referencia(framework: Framework, entrega: number): Record<string, string> {
  return {
    ...blank('ref', framework).files,
    'src/index.ts': INDEX[framework](entrega),
    ...(entrega >= 2 && { 'migrations/001_tarefas.sql': MIGRACAO, 'src/erros.ts': ERROS }),
  }
}
