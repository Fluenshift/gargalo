// The docs a step links to, for the chosen framework (Hono 4 or fetch puro). The player sees only the official page (url, #233);
// title names the link, and text and code are kept for the course rewrite (#235), not shown.

import type { Framework } from './project'

export interface DocEntry {
  /** Stable: guided steps link to it (`GuidedStep.docs`). Unique within docsFor(framework). */
  id: string
  title: string
  text: string
  code?: string
  /** The official page for exactly this thing; absent for our own helpers. */
  url?: string
}

export interface DocSection {
  title: string
  entries: DocEntry[]
}

const HONO: DocSection[] = [
  {
    title: 'Hono: app e rotas',
    entries: [
      {
        id: 'hono-app',
        url: 'https://hono.dev/docs/api/hono',
        title: 'Criar o app',
        text: 'O app é um Hono com o tipo do Env; src/index.ts exporta ele por padrão.',
        code: `import { Hono } from 'hono'
import type { Env } from './env'

const app = new Hono<{ Bindings: Env }>()
export default app`,
      },
      {
        id: 'hono-rotas',
        url: 'https://hono.dev/docs/api/routing',
        title: 'Rotas',
        text: 'Um método por verbo HTTP. O handler recebe o contexto c e devolve uma resposta.',
        code: `app.get('/produtos', (c) => c.json([]))
app.post('/produtos', async (c) => { … })
app.put('/produtos/:id', …)
app.delete('/produtos/:id', …)`,
      },
      {
        id: 'hono-route',
        url: 'https://hono.dev/docs/api/routing#grouping',
        title: 'Rotas em outro arquivo',
        text: 'Cada arquivo cria um Hono e o index monta ele num prefixo com app.route.',
        code: `// src/routes/produtos.ts
export const produtos = new Hono<{ Bindings: Env }>()
produtos.get('/', (c) => …)      // GET /produtos
produtos.get('/:id', (c) => …)   // GET /produtos/1

// src/index.ts
app.route('/produtos', produtos)`,
      },
    ],
  },
  {
    title: 'Hono: ler a requisição',
    entries: [
      {
        id: 'hono-param',
        url: 'https://hono.dev/docs/api/request#param',
        title: 'Parâmetro do caminho',
        text: 'Vem sempre como texto: converta antes de usar.',
        code: `const id = Number(c.req.param('id'))`,
      },
      {
        id: 'hono-query',
        url: 'https://hono.dev/docs/api/request#query',
        title: 'Query string',
        text: 'Texto ou undefined quando não veio.',
        code: `const limite = Number(c.req.query('limite') ?? 20)`,
      },
      {
        id: 'hono-body',
        url: 'https://hono.dev/docs/api/request#json',
        title: 'Corpo JSON',
        text: 'Lança erro se o corpo não for JSON válido.',
        code: `const body = await c.req.json<{ nome: string }>()`,
      },
      {
        id: 'hono-header',
        url: 'https://hono.dev/docs/api/request#header',
        title: 'Cabeçalho',
        text: 'Nome sem diferença de maiúsculas.',
        code: `const token = c.req.header('Authorization')`,
      },
    ],
  },
  {
    title: 'Hono: responder',
    entries: [
      {
        id: 'hono-json',
        url: 'https://hono.dev/docs/api/context#json',
        title: 'JSON com status',
        text: 'c.json(corpo, status); sem status, 200.',
        code: `return c.json(produto, 201)`,
      },
      {
        id: 'hono-header-resposta',
        url: 'https://hono.dev/docs/api/context#header',
        title: 'Cabeçalho na resposta',
        text: 'Chame c.header antes de devolver.',
        code: `c.header('Location', \`/produtos/\${produto.id}\`)
return c.json(produto, 201)`,
      },
      { id: 'hono-sem-corpo', url: 'https://hono.dev/docs/api/context#body', title: 'Sem corpo', text: '204 não tem corpo.', code: `return c.body(null, 204)` },
      {
        id: 'hono-erros',
        url: 'https://hono.dev/docs/api/exception',
        title: 'Erros com HTTPException',
        text: 'Lance de qualquer lugar; o Hono responde com o status. app.onError trata todos num lugar só.',
        code: `import { HTTPException } from 'hono/http-exception'

throw new HTTPException(404, { message: 'Produto não encontrado.' })

app.onError((err, c) => {
  const problem = { 'Content-Type': 'application/problem+json' }
  if (err instanceof HTTPException) return c.json({ type: 'about:blank', title: err.message, status: err.status }, err.status, problem)
  return c.json({ type: 'about:blank', title: 'Erro interno', status: 500 }, 500, problem)
})`,
      },
      {
        id: 'hono-notfound',
        url: 'https://hono.dev/docs/api/hono#not-found',
        title: 'Rota não encontrada',
        text: 'Sem rota, o Hono responde 404 "404 Not Found"; app.notFound troca essa resposta.',
        code: `app.notFound((c) => c.json({ title: 'Rota não encontrada', status: 404 }, 404))`,
      },
    ],
  },
  {
    title: 'Hono: banco',
    entries: [
      {
        id: 'hono-db',
        title: 'c.env.db',
        text: 'O banco chega no Env, em c.env.db.',
        code: `const produtos = await c.env.db.query('SELECT id, nome FROM produtos')`,
      },
    ],
  },
  {
    title: 'Hono: middleware',
    entries: [
      {
        id: 'hono-middleware',
        url: 'https://hono.dev/docs/guides/middleware',
        title: 'Middleware',
        text: "Uma função que roda antes do handler. Se lançar um erro, o handler nem começa e o app.onError responde; com await next(), segue. use('*') vale para todas as rotas do roteador; passado na rota, só para ela.",
        code: String.raw`import type { MiddlewareHandler } from 'hono'

const registrar: MiddlewareHandler = async (c, next) => {
  console.log(c.req.method, c.req.path)
  await next() // segue para o handler
}

rotas.use('*', registrar)                  // todas as rotas deste roteador
rotas.post('/', registrar, async (c) => …) // só esta rota`,
      },
    ],
  },
  {
    title: 'Hono: JWT',
    entries: [
      {
        id: 'hono-jwt',
        url: 'https://hono.dev/docs/helpers/jwt',
        title: 'sign e verify (hono/jwt)',
        text: "sign(dados, segredo, 'HS256') devolve o JWT pronto. verify(token, segredo, 'HS256') confere a assinatura e o exp e devolve os dados; se algo falha, lança um erro, e o name dele diz o quê: JwtTokenExpired quando o exp já passou. O 'HS256' é obrigatório no verify: é o único algoritmo que ele aceita.",
        code: String.raw`import { sign, verify } from 'hono/jwt'

const token = await sign({ sub: '7', exp: Math.floor(Date.now() / 1000) + 60 }, SEGREDO, 'HS256')
const dados = await verify(token, SEGREDO, 'HS256') // { sub: '7', exp: … } ou lança`,
      },
      {
        id: 'hono-jwt-middleware',
        url: 'https://hono.dev/docs/middleware/builtin/jwt',
        title: 'O middleware jwt()',
        text: "O Hono também tem um middleware pronto que confere o token antes da rota e guarda os dados em c.get('jwtPayload'). Ele responde o 401 em texto puro, sem dizer se o token venceu; por isso o curso confere com verify, num exigirLogin seu, e responde em problem+json.",
        code: String.raw`import { jwt } from 'hono/jwt'

app.use('/eu/*', jwt({ secret: SEGREDO, alg: 'HS256' }))
app.get('/eu', (c) => c.json(c.get('jwtPayload')))`,
      },
    ],
  },
]

const FETCH: DocSection[] = [
  {
    title: 'fetch puro: o app',
    entries: [
      {
        id: 'fetch-app',
        url: 'https://developer.mozilla.org/en-US/docs/Web/API/Response',
        title: 'O formato',
        text: 'O mesmo de Bun, Deno e Cloudflare Workers: um objeto com fetch(req, env) que devolve um Response.',
        code: `import type { Env } from './env'

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    return Response.json({ ok: true })
  },
}`,
      },
      {
        id: 'fetch-rotear',
        url: 'https://developer.mozilla.org/pt-BR/docs/Web/API/URL',
        title: 'Rotear por método e caminho',
        text: 'Leia o caminho com new URL(req.url) e decida com if; um regex pega o parâmetro.',
        code: `const { pathname, searchParams } = new URL(req.url)
if (req.method === 'GET' && pathname === '/produtos') return listar(env)
const m = pathname.match(/^\\/produtos\\/(\\d+)$/)
if (m && req.method === 'GET') return buscar(env, Number(m[1]))
return Response.json({ title: 'Rota não encontrada', status: 404 }, { status: 404 })`,
      },
    ],
  },
  {
    title: 'fetch puro: ler a requisição',
    entries: [
      {
        id: 'fetch-query',
        url: 'https://developer.mozilla.org/pt-BR/docs/Web/API/URLSearchParams/get',
        title: 'Query string',
        text: 'searchParams.get devolve texto ou null.',
        code: `const limite = Number(searchParams.get('limite') ?? 20)`,
      },
      {
        id: 'fetch-body',
        url: 'https://developer.mozilla.org/en-US/docs/Web/API/Request/json',
        title: 'Corpo JSON',
        text: 'Lança erro se o corpo não for JSON válido.',
        code: `const body = (await req.json()) as { nome: string }`,
      },
      {
        id: 'fetch-header',
        url: 'https://developer.mozilla.org/en-US/docs/Web/API/Headers/get',
        title: 'Cabeçalho',
        text: 'Nome sem diferença de maiúsculas; null quando não veio.',
        code: `const token = req.headers.get('Authorization')`,
      },
    ],
  },
  {
    title: 'fetch puro: responder',
    entries: [
      {
        id: 'fetch-json',
        url: 'https://developer.mozilla.org/en-US/docs/Web/API/Response/json_static',
        title: 'JSON com status',
        text: 'Response.json(corpo, { status, headers }); sem status, 200.',
        code: `return Response.json(produto, { status: 201, headers: { Location: \`/produtos/\${produto.id}\` } })`,
      },
      {
        id: 'fetch-sem-corpo',
        url: 'https://developer.mozilla.org/pt-BR/docs/Web/HTTP/Reference/Status/204',
        title: 'Sem corpo',
        text: '204 não tem corpo.',
        code: `return new Response(null, { status: 204 })`,
      },
    ],
  },
  {
    title: 'fetch puro: o id no caminho',
    entries: [
      {
        id: 'fetch-param',
        url: 'https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/String/split',
        title: 'Separar o caminho em pedaços',
        text: "split('/') quebra o caminho: o primeiro pedaço é vazio, o segundo é o recurso e o terceiro, o id (texto, ou undefined). O index escolhe a função pelo recurso e passa o id adiante.",
        code: String.raw`// '/produtos/7'.split('/') é ['', 'produtos', '7']
const [, recurso, id] = new URL(req.url).pathname.split('/')
if (recurso === 'produtos') return await produtos(req, env, id)`,
      },
    ],
  },
  {
    title: 'fetch puro: JWT com crypto.subtle',
    entries: [
      {
        id: 'subtle-hmac',
        url: 'https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/sign',
        title: 'HMAC: crypto.subtle.sign e verify',
        text: 'importKey transforma o segredo numa chave HMAC-SHA256. sign calcula a assinatura de um texto; verify diz se uma assinatura bate com o texto, sem você comparar bytes na mão. Tudo é assíncrono e trabalha com bytes: TextEncoder converte o texto.',
        code: String.raw`const texto = new TextEncoder()
const chave = await crypto.subtle.importKey('raw', texto.encode(SEGREDO), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
const assinatura = await crypto.subtle.sign('HMAC', chave, texto.encode('cabecalho.dados'))
const confere = await crypto.subtle.verify('HMAC', chave, assinatura, texto.encode('cabecalho.dados')) // true`,
      },
      {
        id: 'base64url',
        url: 'https://www.rfc-editor.org/rfc/rfc4648#section-5',
        title: 'base64url',
        text: 'O JWT usa base64url: o base64 de sempre, com - e _ no lugar de + e /, e sem o = do fim, para caber numa URL. btoa e atob fazem o base64; as trocas viram base64url e voltam.',
        code: String.raw`const paraBase64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const deBase64url = (parte: string) => Uint8Array.from(atob(parte.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))`,
      },
    ],
  },
]

/** Hono next to Express (#188): the same route in both, and where they differ. Express never runs in the game. */
export const EXPRESS_DOCS: DocSection = {
  title: 'Do Hono para o Express',
  entries: [
    {
      id: 'express-rota',
      url: 'https://expressjs.com/en/guide/routing.html',
      title: 'A mesma rota nos dois',
      text: 'O Express é o framework de Node mais usado, e você vai encontrá-lo em muito código de backend. A rota é quase igual: muda o que o handler recebe e como ele responde. Aqui o Express só aparece para comparar; ele não roda no jogo.',
      code: String.raw`// Hono
app.get('/produtos/:id', async (c) => {
  const id = Number(c.req.param('id'))
  const produto = await buscar(c.env.db, id)
  if (!produto) return c.json({ title: 'Não encontrado', status: 404 }, 404)
  return c.json(produto)
})

// Express
app.get('/produtos/:id', async (req, res) => {
  const id = Number(req.params.id)
  const produto = await buscar(db, id)
  if (!produto) return res.status(404).json({ title: 'Não encontrado', status: 404 })
  res.json(produto)
})`,
    },
    {
      id: 'express-req-res',
      url: 'https://expressjs.com/en/api.html#res',
      title: 'Diferença 1: req e res mutáveis',
      text: 'No Hono o handler devolve a resposta (return c.json(…)), no mesmo formato Request → Response do fetch puro. No Express o handler recebe req e res, que são objetos mutáveis: você chama res.status(…).json(…) para mandar a resposta e não precisa devolver nada. Esquecer de chamar res.json deixa a requisição pendurada, sem resposta. O db também muda de lugar: no Hono vem em c.env, no Express é uma variável que você importa.',
    },
    {
      id: 'express-middleware',
      url: 'https://expressjs.com/en/guide/writing-middleware.html',
      title: 'Diferença 2: middleware',
      text: 'Nos dois o middleware roda antes da rota e decide se a requisição segue. No Hono ele é async (c, next) e quem chama await next() pode mexer na resposta depois. No Express é (req, res, next) e next() só passa a vez, sem esperar a rota terminar.',
      code: String.raw`// Hono
app.use(async (c, next) => {
  await next()
  console.log(c.req.method, c.res.status)
})

// Express
app.use((req, res, next) => {
  res.on('finish', () => console.log(req.method, res.statusCode))
  next()
})`,
    },
    {
      id: 'express-erro',
      url: 'https://expressjs.com/en/guide/error-handling.html',
      title: 'Diferença 3: erro',
      text: 'No Hono, app.onError trata o erro lançado e devolve uma resposta. No Express o tratador é um middleware com quatro argumentos (err, req, res, next), registrado depois das rotas; o Express 5 manda para ele o erro de handlers async sozinho. No Express 4, envolva o await em try/catch e chame next(err), com next entre os argumentos do handler; sem isso o erro não chega ao tratador, a requisição fica sem resposta e, no Node atual, o servidor cai.',
      code: String.raw`// Hono
app.onError((err, c) => c.json({ title: 'Erro interno', status: 500 }, 500))

// Express
app.use((err, req, res, next) => {
  res.status(500).json({ title: 'Erro interno', status: 500 })
})

// Express 4: o erro de um handler async só chega ao tratador por next(err)
app.get('/produtos/:id', async (req, res, next) => {
  try {
    res.json(await buscar(db, Number(req.params.id)))
  } catch (err) {
    next(err)
  }
})`,
    },
  ],
}

/** The API's error format and thrown errors: plain TypeScript, the same in both frameworks. */
export const ERROS_DOCS: DocSection = {
  title: 'Erros da API',
  entries: [
    {
      id: 'problem-json',
      url: 'https://www.rfc-editor.org/rfc/rfc9457.html',
      title: 'problem+json',
      text: 'O formato padrão de erro de API (RFC 9457): Content-Type application/problem+json e um corpo com type, title e status (detail é opcional). Um formato só deixa o cliente tratar todo erro do mesmo jeito.',
      code: `return Response.json(
  { type: 'about:blank', title: 'Não encontrado', status: 404 },
  { status: 404, headers: { 'Content-Type': 'application/problem+json' } },
)`,
    },
    {
      id: 'erro-lancado',
      url: 'https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Statements/try...catch',
      title: 'Lançar e capturar um erro',
      text: 'throw interrompe a função e sobe até o primeiro catch. Uma classe que estende Error carrega dados a mais (o status, por exemplo); instanceof diz qual erro chegou.',
      code: `class ErroHttp extends Error {
  status: number
  constructor(status: number, mensagem: string) {
    super(mensagem)
    this.status = status
  }
}

try {
  throw new ErroHttp(404, 'Não encontrado')
} catch (err) {
  if (err instanceof ErroHttp) console.log(err.status) // 404
}`,
    },
    {
      id: 'response-pronta',
      url: 'https://developer.mozilla.org/pt-BR/docs/Web/API/Response',
      title: 'Devolver um Response pronto',
      text: 'Response é o tipo padrão da web: o fetch puro sempre devolve um. No Hono, um handler também pode devolver um Response em vez de c.json, então a mesma função de erro serve aos dois.',
      code: `app.get('/x', () => Response.json({ ok: true }, { status: 200 }))`,
    },
    {
      id: 'http-helpers',
      title: 'src/http.ts: ErroHttp, problema e deErro',
      text: 'ErroHttp(status, title, detail?, extra?) é um Error que carrega o status. problema(...) monta o Response em problem+json. deErro(err) transforma qualquer erro lançado em resposta: ErroHttp vira o status dele, o resto vira 500.',
      code: `throw new ErroHttp(409, 'Fatura já paga') // de qualquer lugar
return problema(404, 'Rota não encontrada') // um Response pronto
return deErro(err) // no catch, ou em app.onError(deErro)`,
    },
    {
      id: 'id-achado',
      title: 'idDe e achado',
      text: 'idDe(texto) converte o id da URL em número e lança ErroHttp 400 se não for um inteiro válido. achado(valor, nome) devolve o valor, ou lança 404 "<nome> não encontrada" quando a linha não existe.',
      code: `const id = idDe('7') // 7; idDe('abc') lança 400
const fatura = achado(await buscarFatura(db, id), 'Fatura') // ou 404`,
    },
    {
      id: 'zod-refine',
      url: 'https://zod.dev/api#refinements',
      title: 'Zod: regra entre campos',
      text: 'refine roda depois dos campos individuais e recebe o objeto inteiro. O path diz em qual campo o erro aparece.',
      code: `z.object({ origem: z.number(), destino: z.number() })
  .refine((r) => r.origem !== r.destino, { message: 'Devem ser diferentes.', path: ['destino'] })`,
    },
    {
      id: 'zod-validar',
      url: 'https://zod.dev/basics#parsing-data',
      title: 'Zod: safeParse e o 400',
      text: 'safeParse não lança erro: devolve { success, data } ou { success: false, error }. Converta a falha em ErroHttp 400, com a lista de campos no extra, e o deErro a responde em problem+json.',
      code: `const r = cartaoSchema.safeParse(dados)
if (r.success) return r.data
const erros = r.error.issues.map((i) => ({ campo: i.path.join('.'), mensagem: i.message }))
throw new ErroHttp(400, 'Dados inválidos', 'Corrija os campos indicados.', { erros })`,
    },
  ],
}

/** The Env and its db: the same for both frameworks. */
export const ENV_DOCS: DocSection = {
  title: 'Env e banco',
  entries: [
    {
      id: 'env',
      title: 'Env',
      text: 'O que o app recebe de fora: só o banco, em env.db (no Hono, c.env.db). O tipo está em src/env.ts.',
      code: `export interface Env {
  db: {
    query<T>(sql: string, params?: unknown[]): Promise<T[]>
    transaction<R>(fn: (tx: Env['db']) => Promise<R>): Promise<R>
  }
}`,
    },
    {
      id: 'db-query',
      url: 'https://www.postgresql.org/docs/current/sql-prepare.html',
      title: 'db.query',
      text: 'Devolve as linhas como objetos. Valores entram por $1, $2… em params, nunca colados no SQL.',
      code: `const [produto] = await db.query<{ id: number; nome: string }>(
  'SELECT id, nome FROM produtos WHERE id = $1',
  [id],
)`,
    },
    {
      id: 'returning',
      url: 'https://www.postgresql.org/docs/current/dml-returning.html',
      title: 'RETURNING',
      text: 'INSERT e UPDATE devolvem a linha gravada com RETURNING.',
      code: `const [criado] = await db.query('INSERT INTO produtos (nome) VALUES ($1) RETURNING id, nome', [nome])`,
    },
    {
      id: 'db-transaction',
      url: 'https://www.postgresql.org/docs/current/tutorial-transactions.html',
      title: 'db.transaction',
      text: 'Tudo dentro grava junto ou nada grava: um erro desfaz tudo. Use o tx que a função recebe.',
      code: `await db.transaction(async (tx) => {
  const [pedido] = await tx.query<{ id: number }>('INSERT INTO pedidos DEFAULT VALUES RETURNING id')
  await tx.query('INSERT INTO itens (pedido_id, produto_id) VALUES ($1, $2)', [pedido.id, produtoId])
})`,
    },
    {
      id: 'db-erros',
      url: 'https://www.postgresql.org/docs/current/errcodes-appendix.html',
      title: 'Erros do banco',
      text: 'O erro tem code do Postgres: 23505 valor repetido, 23502 campo obrigatório nulo, 23503 referência inválida.',
      code: `try { … } catch (err) {
  if ((err as { code?: string }).code === '23505') return c.json({ title: 'Já existe', status: 409 }, 409)
  throw err
}`,
    },
    {
      id: 'select-colunas',
      url: 'https://www.postgresql.org/docs/current/sql-select.html',
      title: 'Escolher as colunas',
      text: 'SELECT * devolve toda coluna, inclusive as que forem criadas depois. Listar as colunas faz a consulta dizer o que pode sair.',
      code: `// devolve tudo da tabela
await db.query('SELECT * FROM clientes')
// devolve só o que a API pode mostrar
await db.query('SELECT id, nome FROM clientes')`,
    },
    {
      id: 'sql-injecao',
      url: 'https://www.postgresql.org/docs/current/libpq-exec.html#LIBPQ-PQEXECPARAMS',
      title: 'SQL injection',
      text: 'Colar a entrada no texto do SQL deixa quem a enviou escrever SQL. Com $1 e params, o valor chega ao banco separado do comando e nunca é executado.',
      code: `const nome = "x' OR '1'='1"
// ERRADO: o OR vira parte do SQL e casa todas as linhas
await db.query("SELECT id FROM clientes WHERE nome = '" + nome + "'")
// CERTO: o valor é só dado
await db.query('SELECT id FROM clientes WHERE nome = $1', [nome])`,
    },
    {
      id: 'n-mais-um',
      url: 'https://www.postgresql.org/docs/current/functions-comparisons.html#FUNCTIONS-COMPARISONS-ANY-SOME',
      title: 'N+1: uma consulta por linha',
      text: 'Uma consulta dentro de um laço roda uma vez por linha. Busque tudo de uma vez com ANY($1) e agrupe em memória: o número de consultas deixa de crescer com os dados.',
      code: `// N+1: 1 consulta para os autores + 1 para cada um
for (const a of autores) a.livros = await db.query('SELECT titulo FROM livros WHERE autor_id = $1', [a.id])

// 2 consultas, não importa quantos autores
const livros = await db.query('SELECT autor_id, titulo FROM livros WHERE autor_id = ANY($1)', [autores.map((a) => a.id)])`,
    },
    {
      id: 'update-atomico',
      url: 'https://www.postgresql.org/docs/current/sql-update.html',
      title: 'Gravar sem ler antes',
      text: 'Ler, decidir e gravar deixa uma brecha entre a leitura e a gravação: duas requisições passam juntas. Ponha a condição no próprio UPDATE; o banco a confere e grava numa operação só, e RETURNING diz se alguma linha mudou.',
      code: `const vendeu = await db.query('UPDATE ingressos SET vagas = vagas - 1 WHERE id = $1 AND vagas > 0 RETURNING id', [id])
if (!vendeu.length) { /* esgotado */ }`,
    },
    {
      id: 'sql-migracao',
      url: 'https://www.postgresql.org/docs/current/sql-createtable.html',
      title: 'Migração: criar a tabela',
      text: 'Cada arquivo em migrations/ roda uma vez, em ordem de nome. CHECK recusa valores fora da regra; REFERENCES (chave estrangeira) recusa uma linha que aponta para outra inexistente; UNIQUE recusa duplicata.',
      code: `CREATE TABLE faturas (
  id serial PRIMARY KEY,
  cartao int NOT NULL REFERENCES cartoes (id), -- o cartão tem de existir
  valor_centavos int NOT NULL CHECK (valor_centavos > 0), -- sempre positivo
  codigo text NOT NULL UNIQUE -- sem repetição
);`,
    },
    {
      id: 'dinheiro-centavos',
      url: 'https://www.postgresql.org/docs/current/datatype-numeric.html',
      title: 'Dinheiro em centavos inteiros',
      text: 'Ponto flutuante não representa 0,10 exatamente, e as somas acumulam erro. Guarde o valor como inteiro de centavos e converta só para exibir.',
      code: `0.1 + 0.2 // 0.30000000000000004
10 + 20 // 30 centavos: exato`,
    },
    {
      id: 'corrida-saldo',
      url: 'https://www.postgresql.org/docs/current/explicit-locking.html',
      title: 'Condição de corrida no saldo',
      text: 'Ler o saldo, conferir no código e gravar depois deixa uma janela: duas requisições leem o mesmo valor e as duas passam. O banco do navegador roda uma transação por vez e não mostra isso; o checklist confere o SQL de forma estática.',
      code: `// leitura e gravação separadas: duas requisições passam juntas
const [c] = await tx.query('SELECT saldo_centavos FROM contas WHERE id = $1', [id])
if (c.saldo_centavos >= valor) await tx.query('UPDATE contas SET saldo_centavos = saldo_centavos - $1 WHERE id = $2', [valor, id])`,
    },
    {
      id: 'update-condicional',
      url: 'https://www.postgresql.org/docs/current/sql-update.html',
      title: 'UPDATE condicional',
      text: 'Ponha a conferência no próprio UPDATE: o banco confere e grava num comando só. RETURNING vazio significa que nenhuma linha mudou.',
      code: `const [conta] = await tx.query(
  'UPDATE contas SET saldo_centavos = saldo_centavos - $1 WHERE id = $2 AND saldo_centavos >= $1 RETURNING saldo_centavos',
  [valor, id],
)
if (!conta) { /* a conta não existe ou o saldo não bastou */ }`,
    },
    {
      id: 'for-update-ordem',
      url: 'https://www.postgresql.org/docs/current/explicit-locking.html#LOCKING-ROWS',
      title: 'FOR UPDATE e a ordem dos locks',
      text: 'FOR UPDATE trava as linhas até o fim da transação. Duas transações que travam as mesmas linhas em ordens diferentes podem esperar uma pela outra (deadlock); travar sempre em ordem de id evita isso.',
      code: `await tx.query('SELECT id FROM contas WHERE id = ANY($1) ORDER BY id FOR UPDATE', [[de, para]])`,
    },
    {
      id: 'idempotencia',
      url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Idempotency-Key',
      title: 'Idempotência e Idempotency-Key',
      text: 'Uma operação idempotente repetida tem o mesmo efeito de uma vez. O cliente manda uma chave única no cabeçalho Idempotency-Key: mesma chave e mesmo corpo devolvem a resposta original, mesma chave com corpo diferente é 422.',
      code: `POST /pagamentos
Idempotency-Key: pedido-42

{ "valor_centavos": 1500 }`,
    },
    {
      id: 'indice-prefixo',
      url: 'https://www.postgresql.org/docs/current/indexes-opclass.html',
      title: 'Índice para busca por prefixo',
      text: 'LIKE sobre uma expressão sem índice lê a tabela inteira. Um índice na mesma expressão, com text_pattern_ops, deixa o LIKE de prefixo virar uma busca por intervalo. Busca no meio do texto (%x%) não usa esse índice.',
      code: `CREATE INDEX produtos_nome_idx ON produtos (lower(nome) text_pattern_ops);

SELECT id, nome FROM produtos WHERE lower(nome) LIKE $1 ORDER BY lower(nome) LIMIT 20`,
    },
    {
      id: 'like-prefixo',
      url: 'https://www.postgresql.org/docs/current/functions-matching.html#FUNCTIONS-LIKE',
      title: 'LIKE: escapar % e _',
      text: 'Em LIKE, % e _ são curingas. Para tratar a entrada como texto, ponha uma barra invertida antes da própria barra, de % e de _; depois acrescente o % final, o único curinga que você quer.',
      code: `const prefixo = termo.trim().toLowerCase().replace(/[\\\\%_]/g, '\\\\$&') + '%'`,
    },
  ],
}

/** What the E-commerce stages after Health teach: plain TypeScript, SQL and zod, the same in both frameworks. */
const PROJETO_DOCS: DocSection[] = [
  {
    title: 'API: status e ids',
    entries: [
      {
        id: 'status-http',
        url: 'https://developer.mozilla.org/pt-BR/docs/Web/HTTP/Reference/Status',
        title: 'Status HTTP da API',
        text: 'O número diz o resultado. 2xx deu certo, 4xx o cliente errou, 5xx o servidor errou.',
        code: String.raw`200 OK              leu ou atualizou, com corpo
201 Created         criou; o cabeçalho Location diz onde o recurso está
204 No Content      apagou; não leva corpo
400 Bad Request     a entrada tem forma errada (validação)
401 Unauthorized    não sei quem é você (sem token, token inválido ou vencido)
403 Forbidden       sei quem é, mas não pode (papel errado)
404 Not Found       o recurso não existe
409 Conflict        bate com algo que já existe (e-mail repetido)
422 Unprocessable   a forma está certa, mas não dá para processar (produto inexistente)`,
      },
      {
        id: 'achado-404',
        url: 'https://developer.mozilla.org/pt-BR/docs/Web/HTTP/Reference/Status/404',
        title: 'Id inexistente vira 404',
        text: 'O id da URL chega como texto, e uma consulta sem linha dá undefined. Duas funções pequenas lançam o 404 uma vez só, e o app.onError (ou o catch) responde.',
        code: String.raw`export function idDe(texto: string): number {
  const id = Number(texto) // Number('abc') é NaN
  if (!Number.isInteger(id)) throw new ErroHttp(404, 'Recurso não encontrado')
  return id
}

export function achado<T>(valor: T | undefined, nome: string): T {
  if (valor === undefined) throw new ErroHttp(404, nome + ' não encontrado')
  return valor
}`,
      },
    ],
  },
  {
    title: 'SQL e migrações',
    entries: [
      {
        id: 'db-camada',
        title: 'Rotas e SQL em arquivos separados',
        text: 'A rota cuida de HTTP (ler a requisição, escolher o status); o SQL fica em funções de src/db/, que recebem o db. A rota fica curta e o banco, fácil de testar.',
        code: String.raw`// src/db/categorias.ts: só SQL
export async function buscarCategoria(db: Db, id: number) { … }

// src/routes/categorias.ts: só HTTP
const categoria = achado(await buscarCategoria(c.env.db, idDe(id)), 'Categoria')`,
      },
      {
        id: 'db-colunas',
        url: 'https://www.postgresql.org/docs/current/sql-select.html',
        title: 'SELECT com colunas por nome',
        text: 'SELECT * devolve toda coluna, inclusive as que você adicionar depois (uma senha, por exemplo). Liste as colunas que a resposta precisa.',
        code: String.raw`'SELECT id, nome, preco_centavos FROM produtos WHERE id = $1'`,
      },
      {
        id: 'migracao-sql',
        url: 'https://www.postgresql.org/docs/current/ddl-constraints.html',
        title: 'CREATE TABLE e chave estrangeira',
        text: 'Uma migração é um arquivo SQL em migrations/, aplicado quando o projeto é enviado. REFERENCES liga uma coluna à chave de outra tabela: o banco recusa um valor que não existe lá. CHECK e UNIQUE fazem o banco recusar dados ruins.',
        code: String.raw`CREATE TABLE itens (
  id serial PRIMARY KEY,
  pedido_id int NOT NULL REFERENCES pedidos (id), -- precisa existir em pedidos
  quantidade int NOT NULL CHECK (quantidade > 0), -- nunca 0 nem negativo
  codigo text NOT NULL UNIQUE                     -- nunca repetido
);`,
      },
      {
        id: 'on-conflict',
        url: 'https://www.postgresql.org/docs/current/sql-insert.html#SQL-ON-CONFLICT',
        title: 'ON CONFLICT DO NOTHING',
        text: 'Se o INSERT violaria um UNIQUE, em vez de erro ele é ignorado e RETURNING devolve nada: a função devolve undefined e a rota responde 409. É mais seguro que um SELECT antes, que duas requisições simultâneas atravessam juntas.',
        code: String.raw`const [novo] = await db.query(
  'INSERT INTO membros (email) VALUES ($1) ON CONFLICT (email) DO NOTHING RETURNING id, email',
  [email],
)
if (!novo) throw new ErroHttp(409, 'E-mail já cadastrado')`,
      },
      {
        id: 'paginacao-cursor',
        url: 'https://www.postgresql.org/docs/current/queries-limit.html',
        title: 'Paginação por cursor',
        text: 'O cliente guarda o id do último item que viu e pede os seguintes. Leia uma linha a mais que o limite: se ela vier, há próxima página. Limite o tamanho máximo no módulo do banco.',
        code: String.raw`const limite = Math.min(pedido, 50) // teto
const linhas = await db.query('SELECT id, texto FROM comentarios WHERE id > $1 ORDER BY id LIMIT $2', [cursor, limite + 1])
const itens = linhas.slice(0, limite)
const proximoCursor = linhas.length > limite ? itens[limite - 1].id : null`,
      },
      {
        id: 'filtro-opcional',
        url: 'https://www.postgresql.org/docs/current/functions-comparison.html',
        title: 'Filtro opcional numa consulta só',
        text: 'Cada filtro é (parâmetro IS NULL OR condição): com null, vale tudo; com valor, filtra. Assim a consulta é uma só, com ou sem filtros.',
        code: String.raw`'SELECT id, texto FROM comentarios WHERE ($1::text IS NULL OR autor ILIKE $1) ORDER BY id'
// params: [autor ? '%' + autor + '%' : null]`,
      },
    ],
  },
  {
    title: 'Validação com zod',
    entries: [
      {
        id: 'zod-schema',
        url: 'https://zod.dev/api#objects',
        title: 'z.object: a forma da entrada',
        text: 'zod confere em tempo de execução se um dado tem a forma esperada. Cada campo é um tipo com regras encadeadas.',
        code: String.raw`import { z } from 'zod'

const categoriaSchema = z.object({
  nome: z.string().min(1),
  ordem: z.number().int().min(0),
  tags: z.array(z.string()).min(1),
})`,
      },
      {
        id: 'zod-safeparse',
        url: 'https://zod.dev/basics#parsing-data',
        title: 'safeParse',
        text: 'Não lança: devolve { success: true, data } ou { success: false, error }. Os problemas estão em error.issues, cada um com path (onde) e message (o quê).',
        code: String.raw`const r = categoriaSchema.safeParse(dados)
if (!r.success) console.log(r.error.issues) // [{ path: ['nome'], message: '…' }]
else console.log(r.data)                    // já com o tipo do schema`,
      },
      {
        id: 'zod-coerce',
        url: 'https://zod.dev/api#coercion',
        title: 'z.coerce: texto vira número',
        text: 'Tudo que vem na URL é texto. z.coerce.number() converte antes de validar; default dá o valor quando o parâmetro não veio.',
        code: String.raw`const paginaSchema = z.object({
  pagina: z.coerce.number().int().min(1).default(1), // '2' vira 2; ausente vira 1
  busca: z.string().optional(),
})
paginaSchema.parse(Object.fromEntries(new URL(req.url).searchParams))`,
      },
    ],
  },
  {
    title: 'Senhas e tokens',
    entries: [
      {
        id: 'auth-401-403',
        url: 'https://developer.mozilla.org/pt-BR/docs/Web/HTTP/Reference/Status/401',
        title: '401 e 403',
        text: 'Autenticação responde "quem é você?"; autorização, "o que você pode?". 401: sem token, token inválido ou vencido. 403: token válido, mas o papel não pode.',
        code: String.raw`if (!token) throw new ErroHttp(401, 'Não autenticado')
if (sessao.papel !== 'admin') throw new ErroHttp(403, 'Sem permissão')`,
      },
      {
        id: 'hash-senha',
        url: 'https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveBits',
        title: 'Hash de senha com sal',
        text: 'Um hash é uma conta de mão única: confere a senha, mas não a recupera. O sal aleatório por usuário faz senhas iguais terem hashes diferentes. Use um algoritmo lento, como PBKDF2, para dificultar a força bruta.',
        code: String.raw`const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveBits'])
const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: 100_000 }, chave, 256)`,
      },
      {
        id: 'token-assinado',
        url: 'https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/sign',
        title: 'Token assinado',
        text: 'dados.assinatura: os dados (quem é, validade) em base64 e o HMAC deles com um segredo só do servidor. Quem altera os dados não sabe refazer a assinatura. Para conferir, refaça a assinatura e compare; depois confira a validade.',
        code: String.raw`const dados = btoa(JSON.stringify({ sub: 1, exp: Date.now() + 3_600_000 }))
const token = dados + '.' + (await assinar(dados)) // enviado em Authorization: Bearer <token>`,
      },
      {
        id: 'jwt',
        url: 'https://www.rfc-editor.org/rfc/rfc7519',
        title: 'JWT (JSON Web Token)',
        text: 'Um token assinado num formato padrão: cabeçalho.dados.assinatura, cada parte em base64url. Os dados (claims) dizem quem é (sub, em texto) e até quando vale (exp, em segundos desde 1970). Qualquer um lê os dados; só quem tem o segredo assina. Nunca ponha senha neles.',
        code: String.raw`// cabeçalho: { "alg": "HS256", "typ": "JWT" }
// dados:     { "sub": "7", "exp": 1767225600 }
// assinatura: HMAC-SHA256 de "cabeçalho.dados" com o segredo
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI3IiwiZXhwIjoxNzY3MjI1NjAwfQ.…`,
      },
      {
        id: 'senha-helper',
        title: 'src/senha.ts: confereSenha',
        text: 'Vem pronto com o curso. confereSenha(senha, guardado) refaz o hash PBKDF2 da senha digitada com o sal guardado e diz se bate. O hash em si é assunto do curso do E-commerce.',
        code: String.raw`if (!(await confereSenha(senha, usuario.senha_hash))) throw new ErroHttp(401, 'Credenciais inválidas')`,
      },
      {
        id: 'refresh-token',
        url: 'https://www.rfc-editor.org/rfc/rfc6749#section-1.5',
        title: 'Refresh token e rotação',
        text: 'O access token vence rápido; o refresh token vive dias e só serve para pedir um par novo, sem a senha. Na rotação, cada refresh token vale uma vez: o servidor o apaga ao usar e devolve outro, e quem roubou o antigo fica com um token morto.',
        code: String.raw`POST /refresh  { "refresh_token": "r1" }  -> 200 { access_token, refresh_token: "r2" }
POST /refresh  { "refresh_token": "r1" }  -> 401 (r1 já foi usado)`,
      },
      {
        id: 'random-uuid',
        url: 'https://developer.mozilla.org/en-US/docs/Web/API/Crypto/randomUUID',
        title: 'crypto.randomUUID()',
        text: 'Um identificador aleatório de 122 bits, gerado por um gerador criptográfico: impossível de adivinhar. Serve de token opaco, que o banco conhece e o cliente só guarda.',
        code: String.raw`const token = crypto.randomUUID() // '3b241101-e2bb-4255-8caf-4136c566a962'`,
      },
      {
        id: 'delete-returning',
        url: 'https://www.postgresql.org/docs/current/sql-delete.html',
        title: 'DELETE … RETURNING',
        text: 'Apaga e devolve as linhas apagadas numa consulta só. Para gastar algo uma vez só (um convite, um refresh token), apague com WHERE e veja se voltou linha: duas requisições com o mesmo valor não apagam a mesma linha duas vezes.',
        code: String.raw`const [linha] = await db.query('DELETE FROM convites WHERE codigo = $1 RETURNING email', [codigo])
if (!linha) throw new ErroHttp(401, 'Convite inválido') // usado, vencido ou inventado`,
      },
    ],
  },
]

const LIMITE_DOCS: DocSection = {
  title: 'Rate limit',
  entries: [
    {
      id: 'token-bucket',
      url: 'https://www.rfc-editor.org/rfc/rfc2697#section-3',
      title: 'Token bucket',
      text: 'Um balde com no máximo N fichas: cada requisição gasta uma, e as fichas voltam num ritmo fixo. Deixa passar uma rajada do tamanho do balde e segura a média no ritmo de reposição. Para não precisar de um relógio enchendo baldes, guarde quando o balde foi contado e reabasteça pela diferença de tempo.',
      code: String.raw`// capacidade 5, uma ficha a cada 12 segundos
const fichas = Math.min(5, balde.fichas + segundosDesdeAUltima / 12)
if (fichas < 1) // 429: espere Math.ceil((1 - fichas) * 12) segundos`,
    },
    {
      id: 'status-429',
      url: 'https://www.rfc-editor.org/rfc/rfc6585#section-4',
      title: '429 Too Many Requests',
      text: 'O cliente mandou requisições demais num intervalo de tempo (rate limit). A resposta pode trazer o cabeçalho Retry-After, dizendo quanto esperar antes de tentar de novo.',
      code: String.raw`HTTP/1.1 429 Too Many Requests
Content-Type: application/problem+json
Retry-After: 12

{ "type": "about:blank", "title": "Muitas requisições", "status": 429 }`,
    },
    {
      id: 'retry-after',
      url: 'https://www.rfc-editor.org/rfc/rfc9110#field.retry-after',
      title: 'Retry-After',
      text: 'Cabeçalho de resposta que diz quando tentar de novo: um número inteiro de segundos (ou uma data). Um cliente educado espera esse tempo em vez de insistir.',
      code: String.raw`Retry-After: 12   // tente de novo daqui a 12 segundos`,
    },
    {
      id: 'headers',
      url: 'https://developer.mozilla.org/en-US/docs/Web/API/Headers',
      title: 'Headers: get e set',
      text: 'req.headers.get(nome) lê um cabeçalho da requisição, sem diferença de maiúsculas, e devolve null quando ele não veio. resposta.headers.set(nome, valor) põe um cabeçalho num Response antes de devolvê-lo; o valor é sempre texto.',
      code: String.raw`const cliente = req.headers.get('X-Api-Key') // 'ana' ou null
const resposta = problema(429, 'Muitas requisições')
resposta.headers.set('Retry-After', String(12))`,
    },
    {
      id: 'date-now',
      url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Date/getTime',
      title: 'Date e a diferença de tempo',
      text: 'new Date() é o momento atual, e getTime() o converte em milissegundos desde 1970. A diferença entre dois getTime() é o tempo que passou, em milissegundos: divida por 1000 para ter segundos. Uma coluna timestamptz volta do banco como Date.',
      code: String.raw`const agora = new Date()
const segundos = (agora.getTime() - balde.atualizado_em.getTime()) / 1000`,
    },
    {
      id: 'select-for-update',
      url: 'https://www.postgresql.org/docs/current/sql-select.html#SQL-FOR-UPDATE-SHARE',
      title: 'SELECT … FOR UPDATE',
      text: 'Lê as linhas e as trava até o fim da transação: outra transação que tente travar a mesma linha espera a primeira terminar. Só vale dentro de uma transação; sozinho, o SELECT trava e solta na hora.',
      code: String.raw`await db.transaction(async (tx) => {
  const [balde] = await tx.query('SELECT fichas FROM baldes WHERE cliente = $1 FOR UPDATE', [cliente])
  // ... a conta; ninguém mais lê este balde com FOR UPDATE até aqui
  await tx.query('UPDATE baldes SET fichas = $2 WHERE cliente = $1', [cliente, balde.fichas - 1])
})`,
    },
  ],
}

const WEBHOOKS_DOCS: DocSection = {
  title: 'Webhooks',
  entries: [
    {
      id: 'webhook',
      url: 'https://docs.github.com/pt/webhooks/about-webhooks',
      title: 'Webhook',
      text: 'Um POST que a sua API manda para a URL que outro sistema cadastrou, avisando que algo aconteceu. Quem recebe responde 2xx rápido e trata o aviso depois. Como um aviso pode chegar mais de uma vez, quem recebe usa um id para ignorar repetidos.',
      code: String.raw`POST https://loja.exemplo/webhooks
X-Webhook-Id: 42
X-Webhook-Signature: sha256=…
{ "tipo": "pagamento.aprovado", "pagamento": { "id": 1, "valor_centavos": 1500 } }`,
    },
    {
      id: 'outbox',
      url: 'https://www.postgresql.org/docs/current/tutorial-transactions.html',
      title: 'Outbox',
      text: 'Gravar o dado e o aviso sobre ele na mesma transação, numa tabela que funciona como fila. Ou os dois ficam, ou nenhum: o aviso nunca se perde e nunca fala de algo que não foi gravado. Outra rota (ou um worker) lê a fila e entrega.',
      code: String.raw`await db.transaction(async (tx) => {
  const [pagamento] = await tx.query('INSERT INTO pagamentos (valor_centavos) VALUES ($1) RETURNING id', [1500])
  await tx.query('INSERT INTO entregas (url, corpo) VALUES ($1, $2)', [url, JSON.stringify({ pagamento })])
})`,
    },
    {
      id: 'loja-exemplo',
      title: 'env.fetch e a loja de teste',
      text: 'O jogo bloqueia a internet. env.fetch tem o formato do fetch, mas só alcança https://loja.exemplo: /webhooks aceita toda entrega assinada, /instavel recusa as duas primeiras tentativas de cada entrega com 503, e /fora-do-ar sempre responde 503. Outro endereço lança um erro, como se a rede tivesse caído. O que a loja faz aparece no Console.',
      code: String.raw`const resposta = await env.fetch('https://loja.exemplo/webhooks', { method: 'POST', headers, body })`,
    },
    {
      id: 'hmac-webhook',
      url: 'https://www.rfc-editor.org/rfc/rfc2104',
      title: 'Assinatura HMAC',
      text: 'HMAC-SHA256 mistura um segredo com o corpo e dá uma assinatura que só quem conhece o segredo consegue calcular. Quem manda põe a assinatura num cabeçalho; quem recebe refaz a conta com os mesmos bytes do corpo e compara. Igual: o aviso veio de você e ninguém mexeu no corpo.',
      code: String.raw`X-Webhook-Signature: sha256=5257a869e7ecebeda32affa62cdca3fa51cad7e77a0e56ff536d0ce8e108d8bd`,
    },
    {
      id: 'subtle-sign',
      url: 'https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/sign',
      title: 'crypto.subtle.sign',
      text: 'A criptografia que vem no navegador, no Node e no Deno. importKey transforma o segredo numa chave, e sign calcula a assinatura de bytes; TextEncoder transforma texto em bytes. O resultado é um ArrayBuffer, que se escreve em hexadecimal para ir num cabeçalho.',
      code: String.raw`const bytes = new TextEncoder()
const chave = await crypto.subtle.importKey('raw', bytes.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
const assinatura = await crypto.subtle.sign('HMAC', chave, bytes.encode(corpo))
const hex = [...new Uint8Array(assinatura)].map((b) => b.toString(16).padStart(2, '0')).join('')`,
    },
    {
      id: 'fetch-enviar',
      url: 'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch',
      title: 'Enviar com fetch',
      text: 'fetch(url, { method, headers, body }) faz a requisição e devolve um Response. resposta.ok é true para qualquer status de 200 a 299. Um status de erro não lança: só a falta de rede lança.',
      code: String.raw`const resposta = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: corpo })
if (resposta.ok) // entregue`,
    },
    {
      id: 'backoff',
      url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Retry-After',
      title: 'Backoff exponencial',
      text: 'Depois de uma falha, tentar de novo esperando o dobro do tempo da última vez: 2, 4, 8, 16 segundos. Dá tempo para o outro lado voltar sem afogá-lo, e um limite de tentativas impede que um aviso morto fique na fila para sempre. Em produção soma-se um pouco de acaso à espera (jitter).',
      code: String.raw`const espera = 2 ** tentativas // segundos: 2, 4, 8, 16
if (tentativas >= 5) // desiste`,
    },
    {
      id: 'make-interval',
      url: 'https://www.postgresql.org/docs/current/functions-datetime.html',
      title: 'make_interval e now()',
      text: 'now() é o momento da transação, e make_interval(secs => n) é um intervalo de n segundos. Somados, dão uma data no futuro, boa para marcar quando tentar de novo. Um WHERE proxima_em <= now() pega só o que já venceu.',
      code: String.raw`UPDATE entregas SET proxima_em = now() + make_interval(secs => $2) WHERE id = $1`,
    },
    {
      id: 'promise-catch',
      url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/catch',
      title: '.catch numa Promise',
      text: 'promessa.catch(fn) troca um erro por um valor: se a promessa falhar, vale o que fn devolver. Serve para tratar a falta de rede como uma tentativa que falhou, sem derrubar a rota.',
      code: String.raw`const entregue = await enviar(env, entrega).catch(() => false)`,
    },
  ],
}

/** Fundamentos (#243): the machine, HTTP and the TypeScript a first API needs. */
const FUNDAMENTOS_DOCS: DocSection = {
  title: 'Fundamentos: máquina, HTTP e TypeScript',
  entries: [
    {
      id: 'bun-instalar',
      url: 'https://bun.sh/docs/installation',
      title: 'Instalar o Bun',
      text: 'O Bun roda TypeScript e os testes, e instala os pacotes do projeto. No Windows, o comando de instalação vai no PowerShell; no macOS e no Linux, no Terminal. Depois, abra um terminal novo e confira a versão.',
      code: 'bun --version',
    },
    {
      id: 'terminal',
      url: 'https://code.visualstudio.com/docs/terminal/basics',
      title: 'O terminal',
      text: 'O terminal é onde você digita comandos. No VS Code, Terminal > Novo terminal abre um já dentro da pasta do projeto.',
    },
    {
      id: 'ide-pasta',
      url: 'https://code.visualstudio.com/docs/editing/workspaces/workspaces',
      title: 'Abrir a pasta na IDE',
      text: 'Abra a pasta inteira do projeto, e não um arquivo só: assim a IDE mostra todos os arquivos e entende os imports. No VS Code, Arquivo > Abrir pasta.',
    },
    {
      id: 'bun-install',
      url: 'https://bun.sh/docs/pm/cli/install',
      title: 'bun install',
      text: 'Baixa os pacotes que o package.json pede para a pasta node_modules. Rode uma vez por projeto, e de novo quando o package.json mudar.',
      code: 'bun install',
    },
    {
      id: 'bun-test',
      url: 'https://bun.sh/docs/test',
      title: 'bun test',
      text: 'Roda os testes. No kit, bun run test roda os da entrega atual, e bun run test:historico, os das entregas que já passaram.',
      code: 'bun run test\nbun run test:historico',
    },
    {
      id: 'bun-run',
      url: 'https://bun.sh/docs/runtime',
      title: 'bun start',
      text: 'Roda o script start do package.json, que sobe a sua API em http://localhost:3000. Ctrl+C no terminal para a API.',
      code: 'bun start',
    },
    {
      id: 'http-visao',
      url: 'https://developer.mozilla.org/pt-BR/docs/Web/HTTP/Guides/Overview',
      title: 'HTTP: pedido e resposta',
      text: 'Um pedido leva um método (GET lê, POST cria) e um caminho. A resposta volta com um status, cabeçalhos e um corpo.',
      code: 'GET /ola\n\n200 OK\nContent-Type: application/json\n\n{ "mensagem": "olá" }',
    },
    {
      id: 'content-type',
      url: 'https://developer.mozilla.org/pt-BR/docs/Web/HTTP/Reference/Headers/Content-Type',
      title: 'Content-Type',
      text: 'O cabeçalho que diz o formato do corpo. Com application/json, o app lê o corpo como um objeto; sem ele, recebe um texto.',
    },
    {
      id: 'endpoint',
      url: 'https://learn.openapis.org/specification/paths.html',
      title: 'Endpoint',
      text: 'Um endpoint é um método mais um caminho, como GET /status: o endereço de uma operação da API. O contrato lista os endpoints da entrega.',
    },
    {
      id: 'status-200',
      url: 'https://developer.mozilla.org/pt-BR/docs/Web/HTTP/Reference/Status/200',
      title: '200 OK',
      text: 'O pedido deu certo, e o corpo traz a resposta. É o status que um GET bem-sucedido devolve.',
    },
    {
      id: 'status-400',
      url: 'https://developer.mozilla.org/pt-BR/docs/Web/HTTP/Reference/Status/400',
      title: '400 Bad Request',
      text: 'O pedido veio com dados inválidos, como um nome vazio. A culpa é de quem pediu, e o corpo diz o que corrigir.',
    },
    {
      id: 'status-404',
      url: 'https://developer.mozilla.org/pt-BR/docs/Web/HTTP/Reference/Status/404',
      title: '404 Not Found',
      text: 'O que se pediu não existe: um caminho sem rota, ou um recurso que não está no banco.',
    },
    {
      id: 'ts-tipos',
      url: 'https://www.typescriptlang.org/docs/handbook/2/everyday-types.html',
      title: 'Tipos do dia a dia',
      text: 'string, number e boolean são os tipos básicos. Uma interface descreve um objeto: os campos que ele tem e o tipo de cada um.',
      code: 'interface Recado {\n  autor: string\n  texto: string\n}',
    },
    {
      id: 'ts-funcoes',
      url: 'https://www.typescriptlang.org/docs/handbook/2/functions.html',
      title: 'Funções com tipos',
      text: 'Os parâmetros e o retorno levam tipos. autor?: string diz que o autor pode não vir; o tipo depois dos parênteses diz o que a função devolve.',
      code: "function assinatura(autor?: string): string {\n  return autor ? 'por ' + autor : 'anônimo'\n}",
    },
    {
      id: 'template-string',
      url: 'https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Template_literals',
      title: 'Template string',
      text: 'Um texto entre crases, em que ${...} encaixa um valor.',
      code: 'const texto = `por ${autor}`',
    },
    {
      id: 'ts-modulos',
      url: 'https://www.typescriptlang.org/docs/handbook/2/modules.html',
      title: 'import e export',
      text: 'Cada arquivo é um módulo: o que ele exporta com export, outro arquivo importa com import, pelo caminho relativo.',
      code: "// src/recados.ts\nexport function assinatura(autor?: string): string { … }\n\n// src/index.ts\nimport { assinatura } from './recados'",
    },
    {
      id: 'string-trim',
      url: 'https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/String/trim',
      title: 'trim',
      text: 'Tira os espaços das pontas de um texto: "  Ana  ".trim() dá "Ana", e "   ".trim() dá "".',
    },
    {
      id: 'console-log',
      url: 'https://developer.mozilla.org/pt-BR/docs/Web/API/console/log_static',
      title: 'console.log',
      text: 'Escreve valores no Console: o jeito mais rápido de ver o que uma variável tem enquanto a API roda.',
      code: "console.log('nome:', nome)",
    },
    {
      id: 'async-await',
      url: 'https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Statements/async_function',
      title: 'async e await',
      text: 'O banco demora a responder. Uma função async pode esperar com await, e devolve uma Promise: quem a chama também espera com await.',
      code: `async function contar(db: Env['db']): Promise<number> {
  const linhas = await db.query<{ total: number }>('SELECT count(*)::int AS total FROM livros')
  return linhas[0].total
}`,
    },
    {
      id: 'sql-insert',
      url: 'https://www.postgresql.org/docs/current/sql-insert.html',
      title: 'INSERT',
      text: 'Grava uma linha nova: as colunas entre parênteses e os valores na mesma ordem. Uma coluna serial recebe o id sozinha.',
      code: "INSERT INTO livros (titulo, autor) VALUES ('Dom Casmurro', 'Machado de Assis');",
    },
    {
      id: 'order-by',
      url: 'https://www.postgresql.org/docs/current/queries-order.html',
      title: 'ORDER BY',
      text: 'Sem ORDER BY, o banco devolve as linhas em qualquer ordem. ORDER BY id vai do menor para o maior; ORDER BY id DESC, do maior para o menor.',
      code: 'SELECT id, titulo FROM livros ORDER BY id DESC',
    },
    {
      id: 'openapi',
      url: 'https://learn.openapis.org/',
      title: 'OpenAPI',
      text: 'Um formato padrão para descrever uma API: cada rota, o que ela recebe e o que responde. Quem vai usar a API lê isso, e ferramentas geram clientes e telas de teste a partir dele.',
      code: `paths:
  /livros:
    get:
      responses:
        '200':
          description: a lista de livros`,
    },
    {
      id: 'status-201',
      url: 'https://developer.mozilla.org/pt-BR/docs/Web/HTTP/Reference/Status/201',
      title: '201 Created',
      text: 'Deu certo e algo novo foi criado: a resposta de um POST que gravou, com o que foi criado no corpo.',
      code: 'return c.json(livro, 201)',
    },
  ],
}

const TAREFAS_DOCS: DocSection = {
  title: 'Lista de tarefas',
  entries: [
    {
      id: 'sql-default',
      url: 'https://www.postgresql.org/docs/current/ddl-default.html',
      title: 'Valor padrão',
      text: 'DEFAULT dá o valor da coluna quando o INSERT não diz nada: DEFAULT false começa falso, e DEFAULT now() anota o horário em que a linha foi gravada.',
      code: `CREATE TABLE lembretes (
  id serial PRIMARY KEY,
  lido boolean NOT NULL DEFAULT false,
  criado_em timestamptz NOT NULL DEFAULT now()
);`,
    },
    {
      id: 'coalesce',
      url: 'https://www.postgresql.org/docs/current/functions-conditional.html#FUNCTIONS-COALESCE-NVL-IFNULL',
      title: 'COALESCE',
      text: 'Devolve o primeiro valor que não é null. Num UPDATE, COALESCE($2, coluna) troca o valor só quando o novo veio.',
      code: 'UPDATE lembretes SET lido = COALESCE($2, lido) WHERE id = $1',
    },
    {
      id: 'sql-alter-table',
      url: 'https://www.postgresql.org/docs/current/sql-altertable.html',
      title: 'ALTER TABLE',
      text: 'Muda uma tabela que já existe, sem apagar as linhas. ADD COLUMN acrescenta uma coluna; com NOT NULL, o DEFAULT dá o valor das linhas que já estavam lá.',
      code: "ALTER TABLE lembretes ADD COLUMN autor text NOT NULL DEFAULT '';",
    },
    {
      id: 'ts-interface',
      url: 'https://www.typescriptlang.org/docs/handbook/2/objects.html',
      title: 'Interface com métodos',
      text: 'Uma interface também descreve o que um objeto sabe fazer: o nome de cada método, o que ele recebe e o que devolve. Qualquer objeto com esses métodos serve onde a interface é pedida.',
      code: `interface Relogio {
  agora(): Date
}
const doSistema: Relogio = { agora: () => new Date() }
const parado: Relogio = { agora: () => new Date('2026-01-01') }`,
    },
    {
      id: 'repositorio',
      url: 'https://martinfowler.com/eaaCatalog/repository.html',
      title: 'Repositório',
      text: 'Junta num lugar as consultas de um assunto, atrás de uma interface: quem usa pede "as tarefas do aluno", e não escreve SQL. Trocar onde os dados ficam muda só o repositório.',
      code: `interface RepositorioDeLembretes {
  listar(autor: string): Promise<Lembrete[]>
}`,
    },
    {
      id: 'injecao-dependencia',
      url: 'https://martinfowler.com/articles/injection.html',
      title: 'Injeção de dependência',
      text: 'O código recebe pronto o que usa, em vez de criar ali dentro. Quem monta escolhe a implementação: a de verdade no app, outra num teste.',
      code: `function criarApp(deps: { relogio: Relogio }) { /* as rotas usam deps.relogio */ }
criarApp({ relogio: doSistema }) // no app
criarApp({ relogio: parado }) // num teste`,
    },
    {
      id: 'number-isinteger',
      url: 'https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Reference/Global_Objects/Number/isInteger',
      title: 'Number.isInteger',
      text: 'Diz se um valor é um número inteiro. Number("abc") dá NaN, e Number.isInteger(NaN) é false.',
      code: `Number.isInteger(Number('7')) // true
Number.isInteger(Number('abc')) // false`,
    },
  ],
}

/** The docs a step links to: the framework's sections, the API's errors, the Env, Express, then each course's own sections. */
export const docsFor = (framework: Framework): DocSection[] => [
  ...(framework === 'hono' ? HONO : FETCH),
  FUNDAMENTOS_DOCS,
  TAREFAS_DOCS,
  ERROS_DOCS,
  ENV_DOCS,
  EXPRESS_DOCS,
  ...PROJETO_DOCS,
  LIMITE_DOCS,
  WEBHOOKS_DOCS,
]
