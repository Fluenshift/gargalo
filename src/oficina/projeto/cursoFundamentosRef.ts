// Reference solutions of the "Fundamentos" course (#243): the whole project after each delivery, in Hono and in plain fetch.
// Player-facing, so the code and its comments are in Portuguese. src/saudacao.ts and src/erros.ts are shared; src/index.ts differs.

import type { Framework } from './project'
import { blank } from './project'

const lines = (...parts: string[]) => parts.join('\n') + '\n'

/** Delivery 0's app: GET /status says whether the board is up. The kit starts it "fora do ar", and its test fails until it says "no ar". */
const statusHono = (estado: string) =>
  lines(
    "import { Hono } from 'hono'",
    "import type { Env } from './env'",
    '',
    'const app = new Hono<{ Bindings: Env }>()',
    '',
    '// O mural diz se está no ar.',
    `app.get('/status', (c) => c.json({ mural: '${estado}' }))`,
    '',
    'export default app',
  )

const statusFetch = (estado: string) =>
  lines(
    'export default {',
    '  // Toda requisição passa por aqui: cada if confere o método e o caminho.',
    '  async fetch(req: Request): Promise<Response> {',
    '    const { pathname } = new URL(req.url)',
    '    // O mural diz se está no ar.',
    `    if (req.method === 'GET' && pathname === '/status') return Response.json({ mural: '${estado}' })`,
    "    return new Response('Não encontrado', { status: 404 })",
    '  },',
    '}',
  )

/** What a new Fundamentos project has besides src/env.ts: delivery 0's app, before the fix. */
export const PRIMEIRO_APP: Record<Framework, Record<string, string>> = {
  hono: { 'src/index.ts': statusHono('fora do ar') },
  fetch: { 'src/index.ts': statusFetch('fora do ar') },
}

const OLA_HONO = lines(
  "import { Hono } from 'hono'",
  "import type { Env } from './env'",
  '',
  'const app = new Hono<{ Bindings: Env }>()',
  '',
  "app.get('/status', (c) => c.json({ mural: 'no ar' }))",
  '',
  '// GET /ola: c.json responde 200 com o objeto em JSON, e o cabeçalho Content-Type: application/json.',
  "app.get('/ola', (c) => c.json({ mensagem: 'olá' }))",
  '',
  'export default app',
)

const OLA_FETCH = lines(
  'export default {',
  '  async fetch(req: Request): Promise<Response> {',
  '    const { pathname } = new URL(req.url)',
  "    if (req.method === 'GET' && pathname === '/status') return Response.json({ mural: 'no ar' })",
  '    // GET /ola: Response.json responde 200 com o objeto em JSON, e o cabeçalho Content-Type: application/json.',
  "    if (req.method === 'GET' && pathname === '/ola') return Response.json({ mensagem: 'olá' })",
  "    return new Response('Não encontrado', { status: 404 })",
  '  },',
  '}',
)

/** Delivery 2: the greeting is a typed function, apart from the route. Hono reads a missing name as undefined, plain fetch as null. */
const saudacao = (tipo: string) =>
  lines(
    '// O formato da resposta de GET /ola.',
    'export interface Saudacao {',
    '  mensagem: string',
    '}',
    '',
    '// Com nome, "olá, Ana"; sem nome, só "olá".',
    `export function saudacao(${tipo}): Saudacao {`,
    "  if (!nome) return { mensagem: 'olá' }",
    // A template string, as the step teaches: kept out of a template literal here so ${nome} stays as written.
    '  return { mensagem: `olá, ' + '${nome}' + '` }',
    '}',
  )

const NOME_HONO = lines(
  "import { Hono } from 'hono'",
  "import type { Env } from './env'",
  "import { saudacao } from './saudacao'",
  '',
  'const app = new Hono<{ Bindings: Env }>()',
  '',
  "app.get('/status', (c) => c.json({ mural: 'no ar' }))",
  '',
  "// c.req.query('nome') lê o ?nome= da URL e devolve undefined quando ele não vem.",
  "app.get('/ola', (c) => c.json(saudacao(c.req.query('nome'))))",
  '',
  'export default app',
)

const NOME_FETCH = lines(
  "import { saudacao } from './saudacao'",
  '',
  'export default {',
  '  async fetch(req: Request): Promise<Response> {',
  '    const { pathname, searchParams } = new URL(req.url)',
  "    if (req.method === 'GET' && pathname === '/status') return Response.json({ mural: 'no ar' })",
  "    // searchParams.get('nome') lê o ?nome= da URL e devolve null quando ele não vem.",
  "    if (req.method === 'GET' && pathname === '/ola') return Response.json(saudacao(searchParams.get('nome')))",
  "    return new Response('Não encontrado', { status: 404 })",
  '  },',
  '}',
)

const ERROS = lines(
  '// Toda resposta de erro do mural tem o mesmo formato: { "erro": "o que deu errado" }.',
  'export function erro(status: number, mensagem: string): Response {',
  '  return Response.json({ erro: mensagem }, { status })',
  '}',
)

const ERROS_HONO = lines(
  "import { Hono } from 'hono'",
  "import type { Env } from './env'",
  "import { erro } from './erros'",
  "import { saudacao } from './saudacao'",
  '',
  'const app = new Hono<{ Bindings: Env }>()',
  '',
  "app.get('/status', (c) => c.json({ mural: 'no ar' }))",
  '',
  "app.get('/ola', (c) => {",
  "  const nome = c.req.query('nome')",
  '  // Vazio não é ausente: /ola?nome= traz "", e /ola traz undefined.',
  "  if (nome !== undefined && nome.trim() === '') return erro(400, 'O nome não pode ser vazio.')",
  '  return c.json(saudacao(nome))',
  '})',
  '',
  '// Todo pedido que nenhuma rota pegou.',
  "app.notFound(() => erro(404, 'Rota não encontrada.'))",
  '',
  'export default app',
)

const ERROS_FETCH = lines(
  "import { erro } from './erros'",
  "import { saudacao } from './saudacao'",
  '',
  'export default {',
  '  async fetch(req: Request): Promise<Response> {',
  '    const { pathname, searchParams } = new URL(req.url)',
  "    if (req.method === 'GET' && pathname === '/status') return Response.json({ mural: 'no ar' })",
  "    if (req.method === 'GET' && pathname === '/ola') {",
  "      const nome = searchParams.get('nome')",
  '      // Vazio não é ausente: /ola?nome= traz "", e /ola traz null.',
  "      if (nome !== null && nome.trim() === '') return erro(400, 'O nome não pode ser vazio.')",
  '      return Response.json(saudacao(nome))',
  '    }',
  '    // Todo pedido que nenhum if pegou.',
  "    return erro(404, 'Rota não encontrada.')",
  '  },',
  '}',
)

const INDEX: Record<Framework, string[]> = {
  hono: [statusHono('no ar'), OLA_HONO, NOME_HONO, ERROS_HONO],
  fetch: [statusFetch('no ar'), OLA_FETCH, NOME_FETCH, ERROS_FETCH],
}

const SAUDACAO: Record<Framework, string> = { hono: saudacao('nome?: string'), fetch: saudacao('nome: string | null') }

/** The whole project after delivery `entrega` (0 to 3). */
export function referencia(framework: Framework, entrega: number): Record<string, string> {
  return {
    ...blank('ref', framework).files,
    'src/index.ts': INDEX[framework][entrega],
    ...(entrega >= 2 && { 'src/saudacao.ts': SAUDACAO[framework] }),
    ...(entrega >= 3 && { 'src/erros.ts': ERROS }),
  }
}
