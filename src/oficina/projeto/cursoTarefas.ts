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

export const cursoTarefas: ProjectCourse = {
  id: 'tarefas',
  title: 'Lista de tarefas',
  summary: 'Depois de Fundamentos: a API de tarefas do app de uma escola, com banco, validação e um dono para cada tarefa.',
  blank: true,
  after: 'fundamentos',
  stages: [saude, criarListar, umaTarefa],
}
