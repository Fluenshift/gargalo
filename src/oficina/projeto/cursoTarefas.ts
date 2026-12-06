// Course "Lista de tarefas" (#214 phase 4, #245): a CRUD with a database, validation and an owner, after Fundamentos.
// Content approved in docs/specs/curso-lista-de-tarefas.md. Steps at the gap level (spec #235, decision 2): the skeleton of the
// player's own code, with /* … */ where the new part goes. Until delivery 4 only the status of an error counts (owner's decision 2).

import { referencia } from './cursoTarefasRef'
import type { GuidedStep, ProjectCourse, Stage } from './stage'

const ref = (entrega: number) => ({ hono: referencia('hono', entrega), fetch: referencia('fetch', entrega) })

// --- Entrega 1: a API responde ---

const PASSOS_SAUDE: GuidedStep[] = [
  {
    title: 'O app e a primeira rota',
    do: 'Crie src/index.ts com o app e GET /saude, que responde { "status": "ok" }.',
    learn:
      'Toda API começa no src/index.ts: o app e as [rotas](hono-rotas) dele. GET /saude diz se a API está de pé, e é o primeiro endereço que o app da escola chama.',
    example: {
      code: [
        "import { Hono } from 'hono'",
        "import type { Env } from './env'",
        '',
        'const app = new Hono<{ Bindings: Env }>()',
        '',
        "app.get('/saude', async (c) => {",
        "  /* confira o banco e responda { status: 'ok' } */",
        '})',
        '',
        'export default app',
      ].join('\n'),
    },
    docs: ['hono-rotas'],
    check: { kind: 'file', path: 'src/index.ts', contains: ["'/saude'"] },
    byFramework: {
      fetch: {
        learn:
          'Toda API começa no src/index.ts: o fetch e as [rotas](fetch-rotear) dele. GET /saude diz se a API está de pé, e é o primeiro endereço que o app da escola chama.',
        example: {
          code: [
            "import type { Env } from './env'",
            '',
            'export default {',
            '  async fetch(req: Request, env: Env): Promise<Response> {',
            '    const { pathname } = new URL(req.url)',
            "    if (req.method === 'GET' && pathname === '/saude') {",
            "      /* confira o banco e responda { status: 'ok' } */",
            '    }',
            "    return new Response('Não encontrado', { status: 404 })",
            '  },',
            '}',
          ].join('\n'),
        },
        docs: ['fetch-rotear'],
      },
    },
  },
  {
    title: 'A saúde confere o banco',
    do: 'Em GET /saude, rode SELECT 1 com db.query antes de responder: se o banco cair, a rota cai junto.',
    learn:
      'Uma API sem banco não serve o app, então a saúde pergunta ao banco. [db.query](db-query) roda o SQL, e SELECT 1 é a menor consulta que existe: só confere que o banco responde. O banco chega em c.env.db, e a rota espera a resposta com await.',
    docs: ['db-query'],
    check: { kind: 'file', path: 'src/index.ts', contains: ['SELECT 1'] },
    byFramework: {
      fetch: {
        learn:
          'Uma API sem banco não serve o app, então a saúde pergunta ao banco. [db.query](db-query) roda o SQL, e SELECT 1 é a menor consulta que existe: só confere que o banco responde. O banco chega em env.db, e a rota espera a resposta com await.',
      },
    },
  },
  {
    title: 'Rode os testes e envie',
    do: 'Rode bun install e bun run test na pasta do kit e, passando, envie o projeto.',
    learn: 'O teste do kit pede GET /saude e espera { "status": "ok" }. A partir da próxima entrega, a conferência também manda testes escondidos.',
    check: { kind: 'request', path: '/saude', status: 200, body: { status: 'ok' } },
  },
]

const saude: Stage = {
  id: 'saude',
  title: 'A API responde',
  statement: 'Crie o app e GET /saude, que confere o banco com SELECT 1 e responde { "status": "ok" }.',
  contract: [{ endpoint: 'GET /saude', output: '200 { "status": "ok" }' }],
  // The tabs Fundamentos already taught; Carga waits for the delivery that teaches it.
  tools: ['requisicao', 'console', 'openapi'],
  steps: PASSOS_SAUDE,
  files: ['src/index.ts'],
  tests: [{ name: 'GET /saude responde que a API está de pé', requests: [{ request: { path: '/saude' }, expect: { status: 200, body: { status: 'ok' } } }] }],
  hints: [
    'O arquivo é src/index.ts, e ele exporta o app com export default.',
    'A rota é async, porque espera o banco: await c.env.db.query("SELECT 1") no Hono, await env.db.query("SELECT 1") no fetch puro.',
    'Depois do SELECT 1, responda c.json({ status: "ok" }) no Hono, ou Response.json({ status: "ok" }) no fetch puro.',
  ],
  explanation:
    'A rota de saúde é o primeiro endereço que quem cuida da API chama: ela responde só quando a API e o banco estão de pé. É o mesmo app do mural, agora com o banco desde a primeira rota.',
  reference: ref(1),
  review: {
    concepts: ['hono-rotas', 'fetch-rotear', 'db-query'],
    questions: [
      {
        id: 'select-1',
        text: 'Por que GET /saude roda SELECT 1 antes de responder?',
        options: ['Para conferir que o banco responde', 'Para criar a tabela de tarefas', 'Para contar as tarefas'],
        answer: 0,
        why: 'SELECT 1 não lê tabela nenhuma: só pergunta ao banco se ele está de pé. Se ele não responder, a saúde também não responde.',
        step: 'A saúde confere o banco',
      },
      {
        id: 'banco',
        text: 'De onde vem o banco que a rota usa?',
        options: ['Do Env: c.env.db no Hono, env.db no fetch puro', 'De um pacote que a rota importa', 'Do corpo da requisição'],
        answer: 0,
        why: 'O jogo entrega o banco no Env, descrito em src/env.ts; a rota só usa o que recebe.',
        step: 'A saúde confere o banco',
      },
    ],
  },
}

// --- Entrega 2: criar e listar ---

const ESTUDAR = { titulo: 'Estudar SQL', concluida: false }
const TOTAL = 'SELECT count(*)::int AS total FROM tarefas'

const PASSOS_CRIAR: GuidedStep[] = [
  {
    title: 'A tabela tarefas',
    do: 'Crie migrations/001_tarefas.sql com a tabela tarefas: id serial, titulo text obrigatório, concluida boolean que começa false e criada_em com o horário de agora (RN-2).',
    learn:
      'Você já criou uma tabela no mural; a novidade é o [valor padrão](sql-default). DEFAULT false e DEFAULT now() preenchem a coluna quando o INSERT não diz nada. timestamptz guarda a data e a hora, com o fuso.',
    example: {
      file: 'migrations/001_tarefas.sql',
      code: [
        'CREATE TABLE tarefas (',
        '  id serial PRIMARY KEY,',
        '  titulo text NOT NULL,',
        '  concluida boolean NOT NULL /* começa false */,',
        '  criada_em timestamptz NOT NULL /* o horário de agora */',
        ');',
      ].join('\n'),
    },
    docs: ['sql-default', 'sql-migracao'],
    check: { kind: 'file', path: 'migrations/001_tarefas.sql', contains: ['CREATE TABLE tarefas', 'DEFAULT'] },
  },
  {
    title: 'POST /tarefas grava e devolve',
    do: 'Em src/index.ts, crie POST /tarefas: leia titulo do corpo, grave com INSERT … RETURNING e responda 201 com a tarefa.',
    learn:
      '[RETURNING](returning) devolve a linha gravada, com o id e os valores padrão que o banco preencheu. No JSON, a API usa criadaEm, e criada_em AS "criadaEm" troca o nome na própria consulta. O [201](status-201) diz que a tarefa foi criada.',
    example: {
      code: [
        "app.post('/tarefas', async (c) => {",
        '  const { titulo } = await c.req.json()',
        '  const [tarefa] = await c.env.db.query(/* o INSERT, com RETURNING id, titulo, concluida, criada_em AS "criadaEm" */, [titulo])',
        '  /* responda a tarefa com o status 201 */',
        '})',
      ].join('\n'),
    },
    docs: ['returning', 'status-201'],
    check: { kind: 'request', method: 'POST', path: '/tarefas', send: { body: { titulo: 'Estudar SQL' } }, status: 201, body: ESTUDAR },
    byFramework: {
      fetch: {
        example: {
          code: [
            "if (req.method === 'POST' && pathname === '/tarefas') {",
            '  const { titulo } = await req.json()',
            '  const [tarefa] = await env.db.query(/* o INSERT, com RETURNING id, titulo, concluida, criada_em AS "criadaEm" */, [titulo])',
            '  /* responda a tarefa com { status: 201 } */',
            '}',
          ].join('\n'),
        },
      },
    },
  },
  {
    title: 'Título inválido: 400',
    do: 'Responda 400 quando o título não vier, vier vazio, só com espaços ou com mais de 120 caracteres (RN-1).',
    learn:
      'O corpo vem de fora, então a API confere antes de gravar, como o lerRecado do mural. Conte o tamanho depois do [trim](string-trim) e grave o título já sem os espaços das pontas. Até a entrega 4, só o [status](status-400) do erro conta.',
    example: {
      code: [
        '// RN-1: o título, sem os espaços das pontas, tem de 1 a 120 caracteres.',
        'function lerTitulo(corpo: unknown): string | undefined {',
        "  if (typeof corpo !== 'object' || corpo === null) return undefined",
        '  const { titulo } = corpo as Record<string, unknown>',
        '  /* titulo é string? Sem os espaços das pontas, tem de 1 a 120 caracteres? Devolva o título limpo, ou undefined */',
        '}',
      ].join('\n'),
      note: 'Na rota, um corpo que não é JSON faz c.req.json() dar erro: com .catch(() => null), ele vira null, e lerTitulo recusa.',
    },
    docs: ['string-trim', 'status-400'],
    check: { kind: 'request', method: 'POST', path: '/tarefas', send: { body: { titulo: '   ' } }, status: 400 },
    byFramework: {
      fetch: {
        example: {
          code: [
            '// RN-1: o título, sem os espaços das pontas, tem de 1 a 120 caracteres.',
            'function lerTitulo(corpo: unknown): string | undefined {',
            "  if (typeof corpo !== 'object' || corpo === null) return undefined",
            '  const { titulo } = corpo as Record<string, unknown>',
            '  /* titulo é string? Sem os espaços das pontas, tem de 1 a 120 caracteres? Devolva o título limpo, ou undefined */',
            '}',
          ].join('\n'),
          note: 'Na rota, um corpo que não é JSON faz req.json() dar erro: com .catch(() => null), ele vira null, e lerTitulo recusa.',
        },
      },
    },
  },
  {
    title: 'GET /tarefas, da mais nova para a mais antiga',
    do: 'Crie GET /tarefas, que lista as tarefas da mais nova para a mais antiga (RN-7).',
    learn:
      'É o [ORDER BY](order-by) DESC do mural: ORDER BY id DESC põe a última tarefa criada no topo. O id cresce a cada INSERT, então ordena melhor que criada_em, que pode repetir em duas tarefas criadas no mesmo instante.',
    docs: ['order-by'],
    check: { kind: 'file', path: 'src/index.ts', contains: ['ORDER BY id DESC'] },
  },
  {
    title: 'Rode os testes e envie',
    do: 'Rode bun run test e bun run test:historico e envie o projeto.',
    learn:
      'Escondido, a conferência manda um título só de espaços, um de 121 caracteres e um corpo que não é um objeto. Ela também manda um criadaEm no corpo, que a API tem de ignorar (RN-2).',
  },
]

const criarListar: Stage = {
  id: 'criar-listar',
  title: 'Criar e listar',
  statement: 'Crie a tabela tarefas e as rotas POST /tarefas, que cria uma tarefa pendente, e GET /tarefas, que lista da mais nova para a mais antiga.',
  rules: [
    'RN-1. Uma tarefa tem título obrigatório, de 1 a 120 caracteres depois de tirar os espaços das pontas.',
    'RN-2. Uma tarefa nasce pendente (concluida: false) e guarda quando foi criada.',
    'RN-7. A lista vem da mais nova para a mais antiga.',
  ],
  contract: [
    {
      endpoint: 'POST /tarefas',
      input: '{ "titulo": "Estudar SQL" }',
      output: '201 { "id": 1, "titulo": "Estudar SQL", "concluida": false, "criadaEm": "2026-…" }',
      errors: '400 (RN-1)',
    },
    { endpoint: 'GET /tarefas', output: '200 [tarefa, …] (RN-7)' },
  ],
  steps: PASSOS_CRIAR,
  files: ['migrations/001_tarefas.sql', 'src/index.ts'],
  tests: [
    {
      name: 'POST /tarefas cria a tarefa pendente e responde 201',
      requests: [{ request: { method: 'POST', path: '/tarefas', body: { titulo: 'Estudar SQL' } }, expect: { status: 201, body: { id: 1, ...ESTUDAR } } }],
    },
    {
      name: 'POST /tarefas com título vazio responde 400 e não grava',
      requests: [{ request: { method: 'POST', path: '/tarefas', body: { titulo: '' } }, expect: { status: 400 } }],
      db: { sql: TOTAL, rows: [{ total: 0 }] },
    },
    {
      name: 'GET /tarefas lista da mais nova para a mais antiga',
      sequential: true,
      requests: [
        { request: { method: 'POST', path: '/tarefas', body: { titulo: 'Estudar SQL' } }, expect: { status: 201 } },
        { request: { method: 'POST', path: '/tarefas', body: { titulo: 'Ler o capítulo 3' } }, expect: { status: 201 } },
        {
          request: { path: '/tarefas' },
          expect: {
            status: 200,
            body: [
              { id: 2, titulo: 'Ler o capítulo 3', concluida: false },
              { id: 1, ...ESTUDAR },
            ],
          },
        },
      ],
    },
  ],
  hidden: [
    {
      name: 'RN-1: um título só de espaços também é vazio',
      requests: [{ request: { method: 'POST', path: '/tarefas', body: { titulo: '   ' } }, expect: { status: 400 } }],
      db: { sql: TOTAL, rows: [{ total: 0 }] },
    },
    {
      name: 'RN-1: um título de 121 caracteres é longo demais',
      requests: [{ request: { method: 'POST', path: '/tarefas', body: { titulo: 'a'.repeat(121) } }, expect: { status: 400 } }],
    },
    {
      name: 'RN-1: um corpo que não é um objeto responde 400',
      requests: [{ request: { method: 'POST', path: '/tarefas', body: 'Estudar SQL' }, expect: { status: 400 } }],
    },
    {
      name: 'RN-2: criadaEm vem do banco, e não do corpo enviado',
      requests: [{ request: { method: 'POST', path: '/tarefas', body: { titulo: 'Estudar SQL', criadaEm: '2000-01-01T00:00:00Z' } }, expect: { status: 201 } }],
      db: { sql: "SELECT criada_em > now() - interval '1 day' AS agora FROM tarefas", rows: [{ agora: true }] },
    },
  ],
  hints: [
    'A migração cria a tabela com DEFAULT false em concluida e DEFAULT now() em criada_em; o INSERT só manda o título.',
    'lerTitulo confere que titulo é string, tira os espaços com trim e aceita de 1 a 120 caracteres; sem título válido, responda 400.',
    'INSERT INTO tarefas (titulo) VALUES ($1) RETURNING id, titulo, concluida, criada_em AS "criadaEm" devolve a tarefa; GET /tarefas usa ORDER BY id DESC.',
  ],
  explanation:
    'Criar e listar é o começo de todo CRUD. O banco preenche o que é dele, o id, o estado inicial e a data, e a API só aceita do corpo o que conferiu.',
  reference: ref(2),
  review: {
    concepts: ['sql-default', 'returning', 'status-201', 'string-trim', 'order-by'],
    questions: [
      {
        id: 'default',
        text: 'Por que criada_em tem DEFAULT now(), e a API não lê a data do corpo?',
        options: ['Para a data vir do banco, e não de quem chamou', 'Porque o JSON não aceita datas', 'Para a consulta ficar mais rápida'],
        answer: 0,
        why: 'Quem chama a API poderia mandar qualquer data; com o valor padrão, o banco anota o horário em que gravou (RN-2).',
        step: 'A tabela tarefas',
      },
      {
        id: 'returning',
        text: 'O que RETURNING devolve num INSERT?',
        options: ['A linha gravada, com o id e os valores padrão', 'Só quantas linhas foram gravadas', 'O SQL que rodou'],
        answer: 0,
        why: 'Sem RETURNING, a API teria de fazer um SELECT depois para saber o id e a data que o banco deu.',
        step: 'POST /tarefas grava e devolve',
      },
      {
        id: 'trim',
        text: 'Por que o tamanho do título é contado depois do trim?',
        options: ['Para um título só de espaços não contar', 'Para aceitar títulos maiores', 'Porque o banco exige'],
        answer: 0,
        why: 'Um título só de espaços parece cheio, mas está vazio; sem os espaços das pontas, ele tem 0 caracteres (RN-1).',
        step: 'Título inválido: 400',
      },
    ],
  },
}

// --- Entrega 3: uma tarefa ---

const SEED_TAREFAS = "INSERT INTO tarefas (titulo) VALUES ('Estudar SQL'), ('Ler o capítulo 3');"

const PASSOS_UMA: GuidedStep[] = [
  {
    title: 'O id vem no caminho',
    do: 'Crie GET /tarefas/:id, que lê o id do caminho e responde a tarefa, ou 404 quando ela não existe (RN-3).',
    learn:
      'Em /tarefas/:id, o :id é um [parâmetro de rota](hono-param): c.req.param("id") devolve o que veio ali, sempre como texto. Converta em número antes de consultar, e responda 404 quando o SELECT não acha nada.',
    example: {
      code: [
        "app.get('/tarefas/:id', async (c) => {",
        "  const id = lerId(c.req.param('id'))",
        "  if (!id) return erro(404, 'Tarefa não encontrada.')",
        '  const [tarefa] = await c.env.db.query(/* o SELECT da tarefa com esse id */, [id])',
        '  /* sem tarefa, 404; com ela, a tarefa */',
        '})',
      ].join('\n'),
    },
    docs: ['hono-param'],
    check: { kind: 'request', path: '/tarefas/1', status: 200, body: { id: 1, titulo: 'Estudar SQL' } },
    byFramework: {
      fetch: {
        learn:
          'No fetch puro, o id é o terceiro pedaço do caminho: [split](fetch-param) quebra /tarefas/7 em "", "tarefas" e "7", e o "7" ainda é texto. Converta em número antes de consultar, e responda 404 quando o SELECT não acha nada.',
        example: {
          code: [
            "const [, recurso, texto] = pathname.split('/')",
            "if (recurso === 'tarefas' && texto !== undefined) {",
            '  const id = lerId(texto)',
            "  if (!id) return erro(404, 'Tarefa não encontrada.')",
            "  if (req.method === 'GET') {",
            '    const [tarefa] = await env.db.query(/* o SELECT da tarefa com esse id */, [id])',
            '    /* sem tarefa, 404; com ela, a tarefa */',
            '  }',
            '}',
          ].join('\n'),
        },
        docs: ['fetch-param'],
      },
    },
  },
  {
    title: 'Um id que não é número',
    do: 'Escreva lerId(texto), que devolve o id como número, ou undefined quando o texto não é um inteiro positivo, e use em toda rota com id.',
    learn:
      'O caminho vem de quem chama, e /tarefas/abc também chega na rota. Mandar "abc" para WHERE id = $1 faz o banco recusar o valor, e a API responde 500 por culpa do pedido. Number("abc") dá NaN, e [Number.isInteger](number-isinteger) diz se o que veio é um inteiro.',
    example: {
      code: [
        'function lerId(texto: string): number | undefined {',
        '  const id = Number(texto)',
        '  /* um inteiro maior que zero é um id; o resto, undefined */',
        '}',
      ].join('\n'),
    },
    docs: ['number-isinteger'],
    check: { kind: 'request', path: '/tarefas/abc', status: 404 },
  },
  {
    title: 'PATCH: mudar só o que veio',
    do: 'Crie PATCH /tarefas/:id: o corpo pode trazer titulo, concluida ou os dois, e o que não veio fica como está.',
    learn:
      '[COALESCE](coalesce) devolve o primeiro valor que não é null: COALESCE($2, titulo) fica com o título atual quando o novo não veio. Concluir uma tarefa já concluída não é erro, e o UPDATE só grava o mesmo valor de novo (RN-6). Sem linha no RETURNING, a tarefa não existe: 404.',
    example: {
      code: [
        '// O que não veio no corpo vai como null.',
        'const [tarefa] = await c.env.db.query(',
        "  'UPDATE tarefas SET titulo = COALESCE($2, titulo), concluida = /* … */ WHERE id = $1 RETURNING /* as colunas */',",
        '  [id, titulo, concluida],',
        ')',
      ].join('\n'),
    },
    docs: ['coalesce'],
    check: { kind: 'request', method: 'PATCH', path: '/tarefas/1', send: { body: { concluida: true } }, status: 200, body: { id: 1, concluida: true } },
    byFramework: {
      fetch: {
        example: {
          code: [
            '// O que não veio no corpo vai como null.',
            'const [tarefa] = await env.db.query(',
            "  'UPDATE tarefas SET titulo = COALESCE($2, titulo), concluida = /* … */ WHERE id = $1 RETURNING /* as colunas */',",
            '  [id, titulo, concluida],',
            ')',
          ].join('\n'),
        },
      },
    },
  },
  {
    title: 'DELETE e o 204',
    do: 'Crie DELETE /tarefas/:id, que apaga a tarefa e responde 204, ou 404 quando ela não existe.',
    learn:
      'O [204](hono-sem-corpo) diz que deu certo e que não há corpo para mandar. DELETE … RETURNING id devolve as linhas apagadas, e uma lista vazia quer dizer que não havia tarefa com esse id.',
    example: {
      code: [
        'const apagadas = await c.env.db.query(/* o DELETE, com RETURNING id */, [id])',
        '/* nenhuma apagada, 404; senão, 204 sem corpo, com c.body(null, 204) */',
      ].join('\n'),
    },
    docs: ['hono-sem-corpo'],
    check: { kind: 'request', method: 'DELETE', path: '/tarefas/2', status: 204 },
    byFramework: {
      fetch: {
        learn:
          'O [204](fetch-sem-corpo) diz que deu certo e que não há corpo para mandar. DELETE … RETURNING id devolve as linhas apagadas, e uma lista vazia quer dizer que não havia tarefa com esse id.',
        example: {
          code: [
            'const apagadas = await env.db.query(/* o DELETE, com RETURNING id */, [id])',
            '/* nenhuma apagada, 404; senão, 204 sem corpo, com new Response(null, { status: 204 }) */',
          ].join('\n'),
        },
        docs: ['fetch-sem-corpo'],
      },
    },
  },
  {
    title: 'Rode os testes e envie',
    do: 'Rode bun run test e bun run test:historico e envie o projeto.',
    learn: 'Escondido, a conferência pede /tarefas/abc, conclui a mesma tarefa duas vezes e edita um título com espaços nas pontas.',
  },
]

const umaTarefa: Stage = {
  id: 'uma-tarefa',
  title: 'Uma tarefa',
  statement: 'Crie GET, PATCH e DELETE /tarefas/:id: ler, editar e apagar uma tarefa, com 404 quando ela não existe.',
  rules: [
    'RN-3. Pedir, editar ou apagar uma tarefa que não existe responde 404. Um id que não é número também é 404, nunca 500.',
    'RN-6. Concluir uma tarefa já concluída não é erro: responde a tarefa como está.',
  ],
  contract: [
    { endpoint: 'GET /tarefas/:id', output: '200 tarefa', errors: '404 (RN-3)' },
    { endpoint: 'PATCH /tarefas/:id', input: '{ "titulo"?: …, "concluida"?: true }', output: '200 tarefa', errors: '400 (RN-1), 404' },
    { endpoint: 'DELETE /tarefas/:id', output: '204', errors: '404' },
  ],
  steps: PASSOS_UMA,
  files: ['src/index.ts'],
  seed: SEED_TAREFAS,
  tests: [
    {
      name: 'GET /tarefas/1 responde a tarefa',
      requests: [{ request: { path: '/tarefas/1' }, expect: { status: 200, body: { id: 1, ...ESTUDAR } } }],
    },
    { name: 'GET /tarefas/99 responde 404', requests: [{ request: { path: '/tarefas/99' }, expect: { status: 404 } }] },
    {
      name: 'PATCH /tarefas/1 conclui a tarefa',
      requests: [
        {
          request: { method: 'PATCH', path: '/tarefas/1', body: { concluida: true } },
          expect: { status: 200, body: { id: 1, titulo: 'Estudar SQL', concluida: true } },
        },
      ],
      db: { sql: 'SELECT concluida FROM tarefas WHERE id = 1', rows: [{ concluida: true }] },
    },
    {
      name: 'DELETE /tarefas/2 apaga e responde 204',
      requests: [{ request: { method: 'DELETE', path: '/tarefas/2' }, expect: { status: 204 } }],
      db: { sql: 'SELECT id FROM tarefas ORDER BY id', rows: [{ id: 1 }] },
    },
    {
      name: 'PATCH e DELETE de uma tarefa que não existe respondem 404',
      requests: [
        { request: { method: 'PATCH', path: '/tarefas/99', body: { concluida: true } }, expect: { status: 404 } },
        { request: { method: 'DELETE', path: '/tarefas/99' }, expect: { status: 404 } },
      ],
    },
  ],
  hidden: [
    {
      name: 'RN-3: GET /tarefas/abc responde 404, e não 500',
      requests: [
        { request: { path: '/tarefas/abc' }, expect: { status: 404 } },
        { request: { method: 'DELETE', path: '/tarefas/abc' }, expect: { status: 404 } },
      ],
    },
    {
      name: 'RN-6: concluir a mesma tarefa duas vezes responde 200 as duas',
      sequential: true,
      requests: [
        { request: { method: 'PATCH', path: '/tarefas/1', body: { concluida: true } }, expect: { status: 200, body: { concluida: true } } },
        { request: { method: 'PATCH', path: '/tarefas/1', body: { concluida: true } }, expect: { status: 200, body: { concluida: true } } },
      ],
    },
    {
      name: 'RN-1: PATCH com título grava o título sem os espaços das pontas',
      requests: [
        {
          request: { method: 'PATCH', path: '/tarefas/1', body: { titulo: '  Revisar SQL  ' } },
          expect: { status: 200, body: { id: 1, titulo: 'Revisar SQL', concluida: false } },
        },
      ],
    },
  ],
  hints: [
    'O id do caminho chega como texto: lerId converte com Number e só aceita um inteiro maior que zero; o resto é 404.',
    'Sem linha no resultado (SELECT, UPDATE … RETURNING ou DELETE … RETURNING), a tarefa não existe: responda 404.',
    'UPDATE tarefas SET titulo = COALESCE($2, titulo), concluida = COALESCE($3, concluida) WHERE id = $1, com null no que não veio; o DELETE responde 204 sem corpo.',
  ],
  explanation:
    'Com o id no caminho, cada tarefa tem o seu endereço. O 404 vale para a tarefa que não existe e para o id que não poderia existir, e o banco nunca recebe um valor que não confere.',
  reference: ref(3),
  review: {
    concepts: ['hono-param', 'fetch-param', 'number-isinteger', 'coalesce', 'hono-sem-corpo', 'fetch-sem-corpo'],
    questions: [
      {
        id: 'texto',
        text: 'Em GET /tarefas/7, de que tipo é o id que a rota lê do caminho?',
        options: ['Texto: "7", que a API converte em número', 'Número: 7, já convertido', 'Um objeto com o id'],
        answer: 0,
        why: 'Tudo o que vem na URL chega como texto; a API converte, e confere, antes de usar.',
        step: 'O id vem no caminho',
      },
      {
        id: 'abc',
        text: 'Por que /tarefas/abc responde 404, e não 500?',
        options: ['Um id que não é número é uma tarefa que não existe', 'Porque o banco está fora do ar', 'Porque o 500 só vale para POST'],
        answer: 0,
        why: 'O 500 diria que a API quebrou; o pedido é que não serve, e nenhuma tarefa tem o id "abc" (RN-3).',
        step: 'Um id que não é número',
      },
      {
        id: '204',
        text: 'O que o 204 do DELETE diz?',
        options: ['Deu certo, e a resposta não tem corpo', 'A tarefa não existe', 'A tarefa foi criada'],
        answer: 0,
        why: 'Depois de apagar, não há tarefa para devolver: o 204 diz que deu certo sem mandar corpo.',
        step: 'DELETE e o 204',
      },
    ],
  },
}

// --- Entrega 4: validar a entrada ---

const PROBLEM = { 'Content-Type': 'application/problem+json' }
const SEED_FILTRO = "INSERT INTO tarefas (titulo, concluida) VALUES ('Estudar SQL', false), ('Ler o capítulo 3', true);"

const PASSOS_VALIDAR: GuidedStep[] = [
  {
    title: 'Um esquema para cada entrada',
    do: 'Crie src/validacao.ts com os esquemas do zod: NovaTarefa para o POST, Edicao para o PATCH e Filtro para ?concluida=.',
    learn:
      'Um esquema do [zod](zod-schema) descreve num lugar só o formato que a entrada tem de ter, no lugar dos if do lerTitulo. trim, min e max dizem a RN-1 de uma vez. O [refine](zod-refine) acrescenta uma regra entre campos: o PATCH precisa de titulo, de concluida ou dos dois.',
    example: {
      file: 'src/validacao.ts',
      code: [
        "import { z } from 'zod'",
        '',
        'const titulo = z.string() /* sem os espaços das pontas, de 1 a 120 caracteres */',
        '',
        'export const NovaTarefa = z.object({ titulo })',
        '',
        'export const Edicao = z',
        '  .object({ titulo: titulo.optional(), concluida: /* um booleano, opcional */ })',
        '  .refine((e) => /* veio titulo ou concluida */)',
        '',
        "export const Filtro = z.enum(['true', 'false']).optional()",
      ].join('\n'),
    },
    docs: ['zod-schema', 'zod-refine'],
    check: { kind: 'file', path: 'src/validacao.ts', contains: ['export const NovaTarefa', 'export const Edicao', 'export const Filtro'] },
  },
  {
    title: 'safeParse nas rotas',
    do: 'Em POST e PATCH, troque o lerTitulo por safeParse com os esquemas; quando success vier false, responda 400.',
    learn:
      'O [safeParse](zod-safeparse) confere a entrada sem lançar erro: devolve success e, quando deu certo, data já limpa, com o título sem os espaços. Um campo que o esquema não conhece fica de fora de data, então um criadaEm no corpo nem chega ao banco.',
    example: {
      code: [
        'const lido = NovaTarefa.safeParse(await c.req.json().catch(() => null))',
        "if (!lido.success) return erro(400, 'O título tem de 1 a 120 caracteres.')",
        '/* grave lido.data.titulo */',
      ].join('\n'),
    },
    docs: ['zod-safeparse'],
    check: { kind: 'request', method: 'PATCH', path: '/tarefas/1', send: { body: {} }, status: 400 },
    byFramework: {
      fetch: {
        example: {
          code: [
            'const lido = NovaTarefa.safeParse(await req.json().catch(() => null))',
            "if (!lido.success) return erro(400, 'O título tem de 1 a 120 caracteres.')",
            '/* grave lido.data.titulo */',
          ].join('\n'),
        },
      },
    },
  },
  {
    title: 'Erros em problem+json',
    do: 'Mude src/erros.ts para responder no formato problem+json: type, title e status, com o Content-Type application/problem+json.',
    learn:
      'O [problem+json](problem-json) é o formato padrão de erro de API: todo erro com os mesmos campos, e o app da escola trata todos do mesmo jeito. Como toda rota já chama erro(), a mudança é num lugar só.',
    example: {
      file: 'src/erros.ts',
      code: [
        'export function erro(status: number, mensagem: string): Response {',
        '  return Response.json(/* { type, title, status } */, { status, headers: /* o Content-Type do problem+json */ })',
        '}',
      ].join('\n'),
    },
    docs: ['problem-json'],
    check: { kind: 'file', path: 'src/erros.ts', contains: ['application/problem+json'] },
  },
  {
    title: 'O filtro ?concluida=',
    do: 'Em GET /tarefas, leia ?concluida= com o Filtro: true lista as concluídas, false as pendentes, e outro valor responde 400 (RN-7).',
    learn:
      'A [query string](hono-query) chega como texto, e "true" não é o booleano true. O Filtro só aceita os dois textos, e concluida = $1 recebe o booleano já convertido. Sem o parâmetro, a lista vem inteira.',
    docs: ['hono-query'],
    check: { kind: 'request', path: '/tarefas?concluida=true', status: 200, body: [{ id: 2, titulo: 'Ler o capítulo 3', concluida: true }] },
    byFramework: {
      fetch: {
        learn:
          'A [query string](fetch-query) chega como texto, e "true" não é o booleano true. O Filtro só aceita os dois textos, e concluida = $1 recebe o booleano já convertido. Sem o parâmetro, searchParams.get devolve null, e o Filtro espera undefined: use ?? undefined.',
        docs: ['fetch-query'],
      },
    },
  },
  {
    title: 'Rode os testes e envie',
    do: 'Rode bun run test e bun run test:historico e envie o projeto.',
    learn:
      'Os erros mudaram de formato, e o test:historico confere só o status deles, que não mudou. Escondido, a conferência manda um PATCH com corpo {} e um ?concluida=talvez.',
  },
]

const validar: Stage = {
  id: 'validar',
  title: 'Validar a entrada',
  statement: 'Confira toda entrada com o zod, responda todo erro em problem+json e filtre a lista por ?concluida=true ou false.',
  rules: [
    'RN-1. O título tem de 1 a 120 caracteres depois do trim, no POST e no PATCH; um PATCH sem titulo nem concluida responde 400.',
    'RN-7. A lista aceita filtrar por concluida=true|false; outro valor responde 400.',
    'Todo erro responde application/problem+json, com type, title e status.',
  ],
  contract: [
    { endpoint: 'GET /tarefas?concluida=false', output: '200 [tarefa, …] (RN-7)', errors: '400 se concluida não for true nem false' },
    { endpoint: 'PATCH /tarefas/:id', input: '{ "titulo"?: …, "concluida"?: true }', output: '200 tarefa', errors: '400 (RN-1, corpo vazio), 404' },
  ],
  steps: PASSOS_VALIDAR,
  files: ['src/validacao.ts', 'src/erros.ts', 'src/index.ts'],
  seed: SEED_FILTRO,
  tests: [
    {
      name: 'POST /tarefas com título vazio responde 400 em problem+json',
      requests: [{ request: { method: 'POST', path: '/tarefas', body: { titulo: '' } }, expect: { status: 400, headers: PROBLEM, body: { status: 400 } } }],
    },
    {
      name: 'GET /tarefas?concluida=true lista só as concluídas',
      requests: [{ request: { path: '/tarefas?concluida=true' }, expect: { status: 200, body: [{ id: 2, titulo: 'Ler o capítulo 3', concluida: true }] } }],
    },
    {
      name: 'GET /tarefas/99 responde 404 em problem+json',
      requests: [{ request: { path: '/tarefas/99' }, expect: { status: 404, headers: PROBLEM, body: { status: 404 } } }],
    },
  ],
  hidden: [
    {
      name: 'RN-1: PATCH com corpo {} responde 400',
      requests: [{ request: { method: 'PATCH', path: '/tarefas/1', body: {} }, expect: { status: 400, headers: PROBLEM } }],
    },
    { name: 'RN-7: ?concluida=talvez responde 400', requests: [{ request: { path: '/tarefas?concluida=talvez' }, expect: { status: 400, headers: PROBLEM } }] },
    {
      name: 'RN-7: ?concluida=false lista só as pendentes',
      requests: [{ request: { path: '/tarefas?concluida=false' }, expect: { status: 200, body: [{ id: 1, ...ESTUDAR }] } }],
    },
  ],
  hints: [
    'z.string().trim().min(1).max(120) diz a RN-1; o Edicao tem os dois campos opcionais e um refine que exige pelo menos um.',
    'Toda rota já chama erro(): mude só src/erros.ts para Response.json({ type: "about:blank", title: mensagem, status }, { status, headers: { "Content-Type": "application/problem+json" } }).',
    'Filtro.safeParse(c.req.query("concluida")) aceita "true", "false" ou nada; com valor, WHERE concluida = $1 recebe filtro.data === "true".',
  ],
  explanation:
    'Um esquema diz o formato da entrada num lugar só, e a rota confia no que passou. Um formato só de erro deixa o app tratar todo erro do mesmo jeito, e mudar esse formato foi mexer numa função.',
  reference: ref(4),
  review: {
    concepts: ['zod-schema', 'zod-safeparse', 'zod-refine', 'problem-json', 'hono-query', 'fetch-query'],
    questions: [
      {
        id: 'safeparse',
        text: 'O que safeParse devolve quando a entrada não serve?',
        options: ['success false, sem lançar erro', 'Um erro que derruba a rota', 'A entrada já consertada'],
        answer: 0,
        why: 'safeParse nunca lança: a rota olha success e responde 400. O parse, sem o safe, é que lançaria.',
        step: 'safeParse nas rotas',
      },
      {
        id: 'problem',
        text: 'Por que todo erro sai em problem+json?',
        options: ['Um formato só deixa o app tratar todo erro do mesmo jeito', 'Porque o HTTP exige', 'Para o erro ficar menor'],
        answer: 0,
        why: 'Com os mesmos campos em todo erro, o app lê status e title sem saber qual rota falhou.',
        step: 'Erros em problem+json',
      },
      {
        id: 'query',
        text: 'Em ?concluida=true, de que tipo é o valor que a rota lê?',
        options: ['Texto: "true", que a API converte', 'Booleano: true', 'Número: 1'],
        answer: 0,
        why: 'Tudo o que vem na URL é texto; o Filtro confere que é "true" ou "false", e a rota converte.',
        step: 'O filtro ?concluida=',
      },
    ],
  },
}

// --- Entrega 5: cada aluno, suas tarefas ---

const ANA = { 'X-Aluno': 'ana' }
const BIA = { 'X-Aluno': 'bia' }
const SEED_ALUNOS =
  "INSERT INTO tarefas (titulo, aluno, concluida) VALUES ('Estudar SQL', 'ana', false), ('Ler o capítulo 3', 'bia', false), ('Revisar SQL', 'ana', true);"

const lacunaCriarApp: Record<'hono' | 'fetch', string> = {
  hono: [
    'export interface Dependencias {',
    '  tarefas: RepositorioDeTarefas',
    '}',
    '',
    'export function criarApp(deps: Dependencias) {',
    '  const app = new Hono<{ Bindings: Env; Variables: { aluno: string } }>()',
    '  /* as rotas, com deps.tarefas no lugar de c.env.db */',
    '  return app',
    '}',
    '',
    'export default {',
    '  fetch: (req: Request, env: Env) => criarApp({ tarefas: repositorioNoBanco(env.db) }).fetch(req, env),',
    '}',
  ].join('\n'),
  fetch: [
    'export interface Dependencias {',
    '  tarefas: RepositorioDeTarefas',
    '}',
    '',
    'export function criarApp(deps: Dependencias) {',
    '  return {',
    '    async fetch(req: Request, env: Env): Promise<Response> {',
    '      /* as rotas, com deps.tarefas no lugar de env.db */',
    '    },',
    '  }',
    '}',
    '',
    'export default {',
    '  fetch: (req: Request, env: Env) => criarApp({ tarefas: repositorioNoBanco(env.db) }).fetch(req, env),',
    '}',
  ].join('\n'),
}

const PASSOS_DONO: GuidedStep[] = [
  {
    title: 'O dono da tarefa',
    do: 'Crie migrations/002_aluno.sql, que acrescenta à tabela tarefas a coluna aluno, text obrigatório.',
    learn:
      'Uma migração nova muda a tabela que já existe: [ALTER TABLE](sql-alter-table) ADD COLUMN acrescenta a coluna sem apagar as tarefas. A 001 fica como está, porque ela já rodou nos bancos que existem.',
    example: {
      file: 'migrations/002_aluno.sql',
      code: 'ALTER TABLE tarefas ADD COLUMN aluno /* o tipo, NOT NULL e um DEFAULT para as tarefas que já existem */;',
    },
    docs: ['sql-alter-table'],
    check: { kind: 'file', path: 'migrations/002_aluno.sql', contains: ['ADD COLUMN aluno'] },
  },
  {
    title: 'Quem é o aluno: X-Aluno',
    do: 'Leia o aluno do cabeçalho X-Aluno em toda rota de tarefas e responda 401 quando ele não vier, ou vier só com espaços (RN-4).',
    learn:
      'Um [cabeçalho](hono-header) leva informação ao lado do corpo. Um middleware em /tarefas/* lê o X-Aluno uma vez, responde 401 sem ele e guarda o aluno com c.set para as rotas. O [401](auth-401-403) diz que falta saber quem pede; o 403 diria que se sabe e que ele não pode.',
    example: {
      code: [
        "app.use('/tarefas/*', async (c, next) => {",
        "  const aluno = c.req.header('X-Aluno')?.trim()",
        "  /* sem aluno, erro 401; com ele, c.set('aluno', aluno) e await next() */",
        '})',
      ].join('\n'),
    },
    docs: ['hono-header', 'auth-401-403'],
    check: { kind: 'request', path: '/tarefas', status: 401 },
    byFramework: {
      fetch: {
        learn:
          'Um [cabeçalho](fetch-header) leva informação ao lado do corpo. Antes das rotas de tarefas, leia req.headers.get("X-Aluno") uma vez e responda 401 sem ele. O [401](auth-401-403) diz que falta saber quem pede; o 403 diria que se sabe e que ele não pode.',
        example: {
          code: ["const aluno = req.headers.get('X-Aluno')?.trim()", '/* sem aluno, erro 401; com ele, siga para as rotas de tarefas */'].join('\n'),
        },
        docs: ['fetch-header', 'auth-401-403'],
      },
    },
  },
  {
    title: 'O repositório de tarefas',
    do: 'Mova as consultas para src/tarefas/repositorio.ts, atrás da interface RepositorioDeTarefas, e filtre toda consulta pelo aluno (RN-5).',
    learn:
      'Um [repositório](repositorio) junta num lugar as consultas de um assunto, e a [interface](ts-interface) diz o que ele sabe fazer, sem dizer onde as tarefas ficam. Toda consulta leva AND aluno = $2, e a tarefa de outro aluno responde 404, como se não existisse.',
    example: {
      file: 'src/tarefas/repositorio.ts',
      code: [
        'export interface RepositorioDeTarefas {',
        '  listar(aluno: string, concluida?: boolean): Promise<Tarefa[]>',
        '  criar(aluno: string, titulo: string): Promise<Tarefa>',
        '  buscar(aluno: string, id: number): Promise<Tarefa | undefined>',
        '  editar(aluno: string, id: number, mudanca: Mudanca): Promise<Tarefa | undefined>',
        '  apagar(aluno: string, id: number): Promise<boolean>',
        '}',
        '',
        "export function repositorioNoBanco(db: Env['db']): RepositorioDeTarefas {",
        '  return {',
        '    async buscar(aluno, id) {',
        '      const [tarefa] = await db.query<Tarefa>(/* o SELECT, com WHERE id = $1 AND aluno = $2 */, [id, aluno])',
        '      return tarefa',
        '    },',
        '    /* listar, criar, editar e apagar, todos com o aluno */',
        '  }',
        '}',
      ].join('\n'),
      note: 'Use estes nomes e assinaturas: na entrega 6, a escola monta o app com a implementação dela desta interface.',
    },
    docs: ['repositorio', 'ts-interface'],
    check: { kind: 'file', path: 'src/tarefas/repositorio.ts', contains: ['export interface RepositorioDeTarefas', 'export function repositorioNoBanco('] },
  },
  {
    title: 'criarApp: o app recebe o repositório',
    do: 'Em src/index.ts, exporte criarApp(deps), que monta o app com o repositório que recebe, e faça o export default montar com repositorioNoBanco(env.db).',
    learn:
      'As rotas passam a usar deps.tarefas, e não o banco direto: quem monta o app escolhe a implementação. É a [injeção de dependência](injecao-dependencia), e na entrega 6 a escola monta o mesmo app com um repositório que não usa banco.',
    example: { code: lacunaCriarApp.hono },
    docs: ['injecao-dependencia'],
    check: { kind: 'file', path: 'src/index.ts', contains: ['export function criarApp('] },
    byFramework: { fetch: { example: { code: lacunaCriarApp.fetch } } },
  },
  {
    title: 'Rode os testes e envie',
    do: 'Rode bun run test e envie o projeto. Os testes de antes, sem X-Aluno, agora respondem 401.',
    learn:
      'Escondido, a conferência faz a aluna Bia ler, editar e apagar a tarefa de Ana, e confere que ela continua lá. Também manda um X-Aluno só de espaços.',
  },
]

const dono: Stage = {
  id: 'dono',
  title: 'Cada aluno, suas tarefas',
  statement: 'Dê um dono a cada tarefa: o aluno do cabeçalho X-Aluno, que só vê, edita e apaga as próprias. As consultas vão para um repositório.',
  rules: [
    'RN-4. Toda requisição de tarefas diz quem é o aluno no cabeçalho X-Aluno. Sem ele, 401.',
    'RN-5. Um aluno só vê, edita e apaga as próprias tarefas. A tarefa de outro aluno responde 404, como se não existisse (403 contaria que ela existe).',
  ],
  contract: [
    { endpoint: 'GET /tarefas', input: 'X-Aluno: ana', output: '200 [as tarefas de ana, …]', errors: '401 (RN-4)' },
    { endpoint: 'GET /tarefas/:id', input: 'X-Aluno: ana', output: '200 tarefa', errors: '404 se a tarefa é de outro aluno (RN-5)' },
  ],
  steps: PASSOS_DONO,
  files: ['migrations/002_aluno.sql', 'src/tarefas/repositorio.ts', 'src/index.ts'],
  seed: SEED_ALUNOS,
  tests: [
    {
      name: 'sem X-Aluno, GET /tarefas responde 401 em problem+json',
      requests: [{ request: { path: '/tarefas' }, expect: { status: 401, headers: PROBLEM, body: { status: 401 } } }],
    },
    {
      name: 'GET /tarefas lista só as tarefas do aluno',
      requests: [
        {
          request: { path: '/tarefas', headers: ANA },
          expect: {
            status: 200,
            body: [
              { id: 3, titulo: 'Revisar SQL', concluida: true },
              { id: 1, ...ESTUDAR },
            ],
          },
        },
      ],
    },
    {
      name: 'POST /tarefas cria a tarefa do aluno do cabeçalho',
      requests: [
        { request: { method: 'POST', path: '/tarefas', headers: BIA, body: { titulo: 'Estudar SQL' } }, expect: { status: 201, body: { id: 4, ...ESTUDAR } } },
      ],
      db: { sql: 'SELECT aluno FROM tarefas WHERE id = 4', rows: [{ aluno: 'bia' }] },
    },
  ],
  hidden: [
    {
      name: 'RN-5: Bia não lê, não edita e não apaga a tarefa de Ana, que continua lá',
      requests: [
        { request: { path: '/tarefas/1', headers: BIA }, expect: { status: 404 } },
        { request: { method: 'PATCH', path: '/tarefas/1', headers: BIA, body: { concluida: true } }, expect: { status: 404 } },
        { request: { method: 'DELETE', path: '/tarefas/1', headers: BIA }, expect: { status: 404 } },
      ],
      db: { sql: 'SELECT titulo, concluida FROM tarefas WHERE id = 1', rows: [{ titulo: 'Estudar SQL', concluida: false }] },
    },
    {
      name: 'RN-5: GET /tarefas de Bia não traz nenhuma tarefa de Ana',
      requests: [{ request: { path: '/tarefas', headers: BIA }, expect: { status: 200, body: [{ id: 2, titulo: 'Ler o capítulo 3', concluida: false }] } }],
    },
    {
      name: 'RN-4: um X-Aluno só de espaços também é 401',
      requests: [{ request: { path: '/tarefas', headers: { 'X-Aluno': '   ' } }, expect: { status: 401 } }],
    },
  ],
  hints: [
    "A migração 002 faz ALTER TABLE tarefas ADD COLUMN aluno text NOT NULL DEFAULT ''; o INSERT do repositório grava o aluno.",
    'Toda consulta do repositório leva o aluno: WHERE id = $1 AND aluno = $2. Sem linha, a rota responde 404, seja a tarefa inexistente ou de outro aluno.',
    'O middleware de /tarefas/* lê c.req.header("X-Aluno")?.trim(); sem valor, erro(401, …). As rotas usam deps.tarefas, e o export default monta criarApp({ tarefas: repositorioNoBanco(env.db) }).',
  ],
  explanation:
    'Saber quem pede (401) vem antes de saber o que ele pode, e a tarefa de outro aluno responde 404 para não contar que existe. Com as consultas atrás de uma interface, as rotas não sabem onde as tarefas ficam, e o filtro por aluno mora num lugar só.',
  reference: ref(5),
  review: {
    concepts: ['sql-alter-table', 'hono-header', 'fetch-header', 'auth-401-403', 'repositorio', 'ts-interface', 'injecao-dependencia'],
    questions: [
      {
        id: '404-dono',
        text: 'Por que a tarefa de outro aluno responde 404, e não 403?',
        options: ['O 403 contaria que a tarefa existe', 'Porque o 403 só vale para POST', 'Porque o banco não sabe quem é o dono'],
        answer: 0,
        why: 'Com 403, quem pede descobriria que há uma tarefa com aquele id; com 404, ela é igual a uma que não existe (RN-5).',
        step: 'O repositório de tarefas',
      },
      {
        id: '401',
        text: 'Um pedido sem X-Aluno responde qual status?',
        options: ['401: falta dizer quem é o aluno', '404: a rota não existe', '400: o corpo está errado'],
        answer: 0,
        why: 'O 401 diz que a API não sabe quem pede; sem isso, ela não tem como separar as tarefas de cada aluno (RN-4).',
        step: 'Quem é o aluno: X-Aluno',
      },
      {
        id: 'interface',
        text: 'O que a interface RepositorioDeTarefas diz?',
        options: ['O que o repositório sabe fazer, sem dizer onde as tarefas ficam', 'Como a tabela tarefas é criada', 'Quais rotas a API tem'],
        answer: 0,
        why: 'A interface lista os métodos e o que cada um recebe e devolve; repositorioNoBanco é uma implementação, e outra pode guardar em memória.',
        step: 'O repositório de tarefas',
      },
    ],
  },
}

// --- Entrega 6: avisar ao concluir ---

const PASSOS_AVISOS: GuidedStep[] = [
  {
    title: 'O fetch do env',
    do: 'Em src/env.ts, acrescente fetch à interface Env: o jogo entrega um fetch que alcança o app da escola.',
    learn:
      'O jogo bloqueia a internet, e o fetch do env só alcança o app da escola, em https://escola.exemplo. Ele tem o formato do [fetch](fetch-enviar) de sempre: a URL e as opções do pedido.',
    example: { file: 'src/env.ts', code: 'export interface Env {\n  db: { /* … */ }\n  fetch(/* a URL e as opções do pedido */): Promise<Response>\n}' },
    docs: ['fetch-enviar'],
    check: { kind: 'file', path: 'src/env.ts', contains: ['fetch('] },
  },
  {
    title: 'O Avisador e o webhook',
    do: 'Crie src/avisos.ts com a interface Avisador e avisadorDaEscola(enviar), que faz POST em https://escola.exemplo/avisos com { aluno, tarefa } (RN-8).',
    learn:
      'Um [webhook](webhook) é um POST que a sua API manda para o endereço que outro sistema deu, avisando que algo aconteceu. A interface Avisador diz só que há um aviso a dar. avisadorDaEscola é uma implementação, e um avisador por e-mail seria outra.',
    example: {
      file: 'src/avisos.ts',
      code: [
        'export interface Avisador {',
        '  tarefaConcluida(aluno: string, tarefa: Tarefa): Promise<void>',
        '}',
        '',
        "export function avisadorDaEscola(enviar: Env['fetch']): Avisador {",
        '  return {',
        '    async tarefaConcluida(aluno, tarefa) {',
        "      await enviar('https://escola.exemplo/avisos', /* POST, com o JSON { aluno, tarefa } */)",
        '    },',
        '  }',
        '}',
      ].join('\n'),
    },
    docs: ['webhook'],
    check: { kind: 'file', path: 'src/avisos.ts', contains: ['export interface Avisador', 'export function avisadorDaEscola('] },
  },
  {
    title: 'Avisar só quando conclui',
    do: 'Em PATCH /tarefas/:id, chame deps.avisador.tarefaConcluida quando a tarefa passa de pendente a concluída, e não de novo (RN-6, RN-8).',
    learn:
      'Busque a tarefa antes de editar: o aviso vale quando ela estava pendente e ficou concluída. A rota fala só com deps.avisador, e não com o env.fetch, e quem monta o app decide para onde o aviso vai.',
    example: {
      code: [
        'const antes = await deps.tarefas.buscar(aluno, id)',
        '/* sem antes, 404 */',
        'const tarefa = await deps.tarefas.editar(aluno, id, lido.data)',
        '/* avise com deps.avisador quando antes estava pendente e tarefa está concluída */',
      ].join('\n'),
    },
    check: { kind: 'file', path: 'src/index.ts', contains: ['deps.avisador.tarefaConcluida('] },
  },
  {
    title: 'criarApp com o avisador',
    do: 'Acrescente avisador às Dependencias, e faça o export default montar o app com avisadorDaEscola(env.fetch).',
    learn:
      'É a [injeção de dependência](injecao-dependencia) completa: o app recebe o repositório e o avisador prontos. Com o banco e o webhook só no export default, a escola monta o mesmo app com outros, sem banco e sem rede.',
    docs: ['injecao-dependencia'],
    check: { kind: 'file', path: 'src/index.ts', contains: ['avisadorDaEscola(env.fetch)'] },
  },
  {
    title: 'Rode os testes e envie',
    do: 'Rode bun run test e envie o projeto.',
    learn:
      'Escondido, a conferência conclui a mesma tarefa duas vezes e edita só um título. A terceira estrela é a mudança da escola: ela monta o app com criarApp e as implementações dela, sem env.db nem env.fetch.',
  },
]

const avisos: Stage = {
  id: 'avisos',
  title: 'Avisar ao concluir',
  statement: 'Quando uma tarefa é concluída, avise o app da escola por webhook, atrás da interface Avisador que o app recebe pronto.',
  rules: [
    'RN-8. Ao concluir uma tarefa, a API avisa o app da escola: POST https://escola.exemplo/avisos com { "aluno": …, "tarefa": … }.',
    'RN-6. Concluir uma tarefa já concluída não é erro, e não avisa de novo.',
    'Mudança da escola: os avisos também vão para o e-mail do aluno, e a equipe dela testa a API sem banco. src/index.ts exporta criarApp({ tarefas, avisador }), e as rotas usam só o que recebem.',
  ],
  contract: [
    { endpoint: 'PATCH /tarefas/:id', input: '{ "concluida": true }', output: '200 tarefa, e um aviso à escola (RN-8)', errors: '400, 404' },
    { endpoint: 'POST https://escola.exemplo/avisos', input: '{ "aluno": "ana", "tarefa": { "id": 1, … } }', output: '204 (o app da escola)' },
  ],
  steps: PASSOS_AVISOS,
  files: ['src/env.ts', 'src/avisos.ts', 'src/index.ts'],
  seed: SEED_ALUNOS,
  tests: [
    {
      name: 'concluir uma tarefa avisa a escola',
      requests: [
        {
          request: { method: 'PATCH', path: '/tarefas/1', headers: ANA, body: { concluida: true } },
          expect: { status: 200, body: { id: 1, concluida: true } },
        },
      ],
      avisos: [{ aluno: 'ana', tarefa: { id: 1, titulo: 'Estudar SQL', concluida: true } }],
    },
  ],
  hidden: [
    {
      name: 'RN-6 e RN-8: concluir uma tarefa já concluída não avisa de novo',
      sequential: true,
      requests: [
        { request: { method: 'PATCH', path: '/tarefas/1', headers: ANA, body: { concluida: true } }, expect: { status: 200 } },
        { request: { method: 'PATCH', path: '/tarefas/1', headers: ANA, body: { concluida: true } }, expect: { status: 200 } },
        { request: { method: 'PATCH', path: '/tarefas/3', headers: ANA, body: { concluida: true } }, expect: { status: 200 } },
      ],
      avisos: [{ aluno: 'ana', tarefa: { id: 1 } }],
    },
    {
      name: 'RN-8: editar só o título não avisa',
      requests: [{ request: { method: 'PATCH', path: '/tarefas/1', headers: ANA, body: { titulo: 'Revisar' } }, expect: { status: 200 } }],
      avisos: [],
    },
  ],
  change: [
    {
      name: 'Mudança da escola: o app roda com outro repositório e outro avisador, montado por criarApp',
      deps: true,
      sequential: true,
      requests: [
        { request: { method: 'POST', path: '/tarefas', headers: ANA, body: { titulo: 'Estudar SQL' } }, expect: { status: 201, body: { id: 1, ...ESTUDAR } } },
        {
          request: { method: 'PATCH', path: '/tarefas/1', headers: ANA, body: { concluida: true } },
          expect: { status: 200, body: { id: 1, concluida: true } },
        },
        { request: { path: '/tarefas', headers: BIA }, expect: { status: 200, body: [] } },
      ],
      avisos: [{ aluno: 'ana', tarefa: { id: 1, titulo: 'Estudar SQL', concluida: true } }],
    },
  ],
  hints: [
    'avisadorDaEscola recebe o fetch do env e faz POST em https://escola.exemplo/avisos com o JSON { aluno, tarefa }.',
    'No PATCH, busque a tarefa antes de editar e avise só se antes.concluida era false e tarefa.concluida é true.',
    'As rotas chamam deps.avisador, nunca env.fetch: o export default monta criarApp({ tarefas: repositorioNoBanco(env.db), avisador: avisadorDaEscola(env.fetch) }).',
  ],
  explanation:
    'O webhook avisa a escola, e a interface Avisador deixa trocar para onde o aviso vai sem mexer nas rotas. Quem recebe as dependências prontas pode ser montado com outras, e foi assim que a escola testou a API sem banco nem rede.',
  reference: ref(6),
  review: {
    concepts: ['webhook', 'injecao-dependencia', 'fetch-enviar'],
    questions: [
      {
        id: 'webhook',
        text: 'O que é o webhook da escola?',
        options: [
          'Um POST que a API manda para o endereço que a escola deu',
          'Uma rota que a escola chama para ler as tarefas',
          'Uma tabela de avisos no banco',
        ],
        answer: 0,
        why: 'No webhook, quem avisa é a sua API: ela chama o endereço da escola quando algo acontece, sem a escola perguntar.',
        step: 'O Avisador e o webhook',
      },
      {
        id: 'di',
        text: 'Por que a rota chama deps.avisador, e não o env.fetch direto?',
        options: ['Para quem monta o app escolher para onde o aviso vai', 'Porque o env.fetch é mais lento', 'Porque o Hono não deixa usar fetch'],
        answer: 0,
        why: 'Com o avisador recebido pronto, o app de verdade usa o webhook, e o teste da escola usa um avisador que só anota.',
        step: 'criarApp com o avisador',
      },
      {
        id: 'uma-vez',
        text: 'Concluir uma tarefa já concluída avisa a escola de novo?',
        options: ['Não: o aviso é só quando ela passa de pendente a concluída', 'Sim, a cada PATCH', 'Só se o título mudar'],
        answer: 0,
        why: 'A rota compara a tarefa de antes com a de depois; concluir de novo não muda nada, então não há o que avisar (RN-6).',
        step: 'Avisar só quando conclui',
      },
    ],
  },
}

export const cursoTarefas: ProjectCourse = {
  id: 'tarefas',
  title: 'Lista de tarefas',
  summary: 'Depois de Fundamentos: a API de tarefas do app de uma escola, com banco, validação e um dono para cada tarefa.',
  blank: true,
  after: 'fundamentos',
  stages: [saude, criarListar, umaTarefa, validar, dono, avisos],
}
