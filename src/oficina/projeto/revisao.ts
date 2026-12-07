// Code review (#214, phase 5): a ready-made project with four planted bugs, one delivery each, from the easiest to the
// hardest: field leakage, SQL injection, N+1 and a race condition. Each delivery reproduces the bug, fixes it and keeps the
// visible tests green; the hidden ones catch the fix that only looks right, and the last delivery carries the client's change.

import type { Project } from './project'
import type { ProjectCourse, Stage } from './stage'

const MIGRATION = `CREATE TABLE usuarios (id serial PRIMARY KEY, nome text NOT NULL, email text NOT NULL, senha_hash text NOT NULL);
CREATE TABLE produtos (id serial PRIMARY KEY, nome text NOT NULL, estoque int NOT NULL CHECK (estoque >= 0));
CREATE TABLE compras (id serial PRIMARY KEY, produto_id int NOT NULL REFERENCES produtos (id));
CREATE TABLE pedidos (id serial PRIMARY KEY, cliente text NOT NULL);
CREATE TABLE itens (id serial PRIMARY KEY, pedido_id int NOT NULL REFERENCES pedidos (id), produto text NOT NULL, qtd int NOT NULL);
`

// telefone comes in the seed, as a column another team added later: projects saved before #214 keep their migration.
const SEED = `ALTER TABLE usuarios ADD COLUMN telefone text NOT NULL DEFAULT '';
INSERT INTO usuarios (nome, email, senha_hash, telefone) VALUES
  ('Ana', 'ana@exemplo.com', 'h1', '85 91111-1111'), ('Beto', 'beto@exemplo.com', 'h2', '85 92222-2222'), ('Joana D''Arc', 'joana@exemplo.com', 'h3', '85 93333-3333');
INSERT INTO produtos (nome, estoque) VALUES ('Caneta', 1);
INSERT INTO pedidos (cliente) VALUES ('Ana'), ('Beto'), ('Ana'), ('Beto'), ('Caio');
INSERT INTO itens (pedido_id, produto, qtd) VALUES (1, 'Caneta', 2), (1, 'Lápis', 1), (2, 'Caneta', 1), (3, 'Lápis', 4), (4, 'Caneta', 3);
`

const CONFLICT =
  "Response.json({ type: 'about:blank', title: 'Sem estoque', status: 409 }, { status: 409, headers: { 'Content-Type': 'application/problem+json' } })"

/** The four route bodies are the only difference between the buggy project and its fixes. */
const routes = (usuarios: string, busca: string, comprar: string, pedidos: string) => `export default {
  async fetch(req: Request, env: any): Promise<Response> {
    const url = new URL(req.url)
    const parts = url.pathname.split('/').filter(Boolean)

    if (req.method === 'GET' && url.pathname === '/usuarios') {
${usuarios}
    }

    if (req.method === 'GET' && url.pathname === '/usuarios/busca') {
${busca}
    }

    if (req.method === 'POST' && parts[0] === 'produtos' && parts[2] === 'comprar') {
      const id = Number(parts[1])
${comprar}
    }

    if (req.method === 'GET' && url.pathname === '/pedidos') {
${pedidos}
    }

    return new Response(null, { status: 404 })
  },
}
`

/** In delivery order: the leak, the injection, the N+1 and the race. */
const BUGGY = [
  "      return Response.json(await env.db.query('SELECT * FROM usuarios ORDER BY id'))",
  `      const nome = url.searchParams.get('nome') ?? ''
      return Response.json(await env.db.query("SELECT id, nome, email FROM usuarios WHERE nome = '" + nome + "'"))`,
  `      const pedidos = await env.db.query('SELECT id, cliente FROM pedidos ORDER BY id')
      for (const pedido of pedidos) {
        pedido.itens = await env.db.query('SELECT produto, qtd FROM itens WHERE pedido_id = $1 ORDER BY id', [pedido.id])
      }
      return Response.json(pedidos)`,
  `      const [produto] = await env.db.query('SELECT estoque FROM produtos WHERE id = $1', [id])
      if (!produto || produto.estoque < 1) return ${CONFLICT}
      await env.db.query('UPDATE produtos SET estoque = $1 WHERE id = $2', [produto.estoque - 1, id])
      await env.db.query('INSERT INTO compras (produto_id) VALUES ($1)', [id])
      return Response.json({ ok: true }, { status: 201 })`,
]

const FIXED = [
  "      return Response.json(await env.db.query('SELECT id, nome, email FROM usuarios ORDER BY id'))",
  `      const nome = url.searchParams.get('nome') ?? ''
      return Response.json(await env.db.query('SELECT id, nome, email FROM usuarios WHERE nome = $1', [nome]))`,
  `      const pedidos = await env.db.query('SELECT id, cliente FROM pedidos ORDER BY id')
      const itens = await env.db.query('SELECT pedido_id, produto, qtd FROM itens WHERE pedido_id = ANY($1) ORDER BY id', [pedidos.map((p: any) => p.id)])
      return Response.json(pedidos.map((p: any) => ({ ...p, itens: itens.filter((i: any) => i.pedido_id === p.id).map(({ produto, qtd }: any) => ({ produto, qtd })) })))`,
  `      const [baixa] = await env.db.transaction(async (tx: any) => {
        const linhas = await tx.query('UPDATE produtos SET estoque = estoque - 1 WHERE id = $1 AND estoque > 0 RETURNING estoque', [id])
        if (linhas.length) await tx.query('INSERT INTO compras (produto_id) VALUES ($1)', [id])
        return linhas
      })
      return baixa ? Response.json({ ok: true, estoque: baixa.estoque }, { status: 201 }) : ${CONFLICT}`,
]

/** The project with the first `fixed` bugs fixed: 0 is the one the player gets, 4 the whole review done. */
function project(fixed: number): Record<string, string> {
  const [usuarios, busca, pedidos, comprar] = BUGGY.map((b, i) => (i < fixed ? FIXED[i] : b))
  return { 'src/index.ts': routes(usuarios, busca, comprar, pedidos), 'migrations/001_init.sql': MIGRATION }
}

/** The project ends in fetch puro, whatever the player would have picked: the course fixes it. */
const ref = (fixed: number) => ({ hono: project(fixed), fetch: project(fixed) })

const USUARIOS = [
  { id: 1, nome: 'Ana', email: 'ana@exemplo.com' },
  { id: 2, nome: 'Beto', email: 'beto@exemplo.com' },
  { id: 3, nome: "Joana D'Arc", email: 'joana@exemplo.com' },
]

const busca = (nome: string) => `/usuarios/busca?nome=${encodeURIComponent(nome)}`
const INJECAO = busca("x' OR '1'='1")

const PEDIDOS_COM_ITENS = [
  {
    id: 1,
    cliente: 'Ana',
    itens: [
      { produto: 'Caneta', qtd: 2 },
      { produto: 'Lápis', qtd: 1 },
    ],
  },
  { id: 2, cliente: 'Beto', itens: [{ produto: 'Caneta', qtd: 1 }] },
  { id: 3, cliente: 'Ana', itens: [{ produto: 'Lápis', qtd: 4 }] },
  { id: 4, cliente: 'Beto', itens: [{ produto: 'Caneta', qtd: 3 }] },
  { id: 5, cliente: 'Caio', itens: [] },
]

/** GET /pedidos once the N+1 is gone: the orders, then the items of all of them at once. */
const MAX_QUERIES = 2

const COMPRAR = { method: 'POST' as const, path: '/produtos/1/comprar' }
const SEM_ESTOQUE = { status: 409, headers: { 'Content-Type': 'application/problem+json' } }

const ENVIE = {
  title: 'Rode os testes e envie',
  do: 'Rode bun run test e envie o projeto.',
}

// --- Entrega 1: vazamento ---

const vazamento: Stage = {
  id: 'vazamento',
  title: 'Vazamento de campos',
  statement: 'GET /usuarios entrega a tabela inteira, senha_hash incluída. Reproduza o vazamento e faça a rota escolher o que sai.',
  rules: [
    'RN-1. GET /usuarios devolve de cada usuário só id, nome e email: senha_hash, telefone e qualquer coluna nova ficam de fora.',
    'RN-2. A lista continua com todos os usuários, em ordem de id.',
  ],
  contract: [{ endpoint: 'GET /usuarios', output: '200 [{ "id": 1, "nome": "Ana", "email": "ana@exemplo.com" }, …]' }],
  steps: [
    {
      title: 'Reproduza: veja o que a rota devolve',
      do: 'Envie o projeto como veio e clique em Testar agora: leia, campo por campo, o corpo de GET /usuarios.',
      learn:
        'Revisar começa por reproduzir: antes de mexer no código, veja o bug acontecer. Uma rota que devolve linhas sem escolher as colunas entrega tudo o que a tabela tem, inclusive o que ninguém deveria ver.',
      check: { kind: 'request', path: '/usuarios', status: 200 },
    },
    {
      title: 'Escolha as colunas',
      do: 'Em src/index.ts, troque o SELECT * de GET /usuarios pelas colunas id, nome e email (RN-1).',
      learn:
        'SELECT * devolve toda coluna da tabela, e a coluna sensível que alguém acrescentar amanhã vaza sozinha. Tirar senha_hash da resposta à mão tem o mesmo defeito. Listar as [colunas](select-colunas) faz da consulta a lista do que pode sair.',
      example: {
        file: 'modelo',
        code: String.raw`// Antes: devolve tudo, até a coluna cpf.
//   await env.db.query('SELECT * FROM clientes ORDER BY id')

// Depois: só o que o cliente da API precisa ver.
return Response.json(await env.db.query('SELECT id, nome, cidade FROM clientes ORDER BY id'))`,
        note: 'No seu caso: a tabela é usuarios, e o que pode sair é id, nome e email.',
      },
      docs: ['select-colunas'],
      check: { kind: 'request', path: '/usuarios', status: 200, absent: ['senha_hash', 'telefone'] },
    },
    {
      ...ENVIE,
      learn:
        'Os testes do kit conferem que senha_hash não sai e que a lista continua com os três usuários. Escondido, a conferência procura também o telefone.',
    },
  ],
  files: ['src/index.ts'],
  seed: SEED,
  tests: [
    {
      name: 'RN-1: GET /usuarios não devolve senha_hash',
      requests: [{ request: { path: '/usuarios' }, expect: { status: 200, absent: ['senha_hash'] } }],
    },
    { name: 'RN-2: GET /usuarios lista os três usuários', requests: [{ request: { path: '/usuarios' }, expect: { status: 200, body: USUARIOS } }] },
  ],
  hidden: [
    {
      name: 'RN-1: o telefone também não sai',
      requests: [{ request: { path: '/usuarios' }, expect: { status: 200, absent: ['telefone'] } }],
    },
  ],
  hints: [
    'Procure a rota que devolve linhas sem dizer quais colunas: SELECT * entrega a tabela inteira.',
    'Em GET /usuarios, escreva as colunas que podem sair: SELECT id, nome, email FROM usuarios ORDER BY id.',
    'Não tire senha_hash da resposta depois da consulta: o telefone, e a próxima coluna sensível, continuam saindo.',
  ],
  explanation:
    'Quem escolhe as colunas escolhe o que sai. Um SELECT * passa em teste de caminho feliz e vaza a próxima coluna que alguém criar; a lista de colunas é a lista do que a API promete.',
  reference: ref(1),
  review: {
    concepts: ['select-colunas'],
    questions: [
      {
        id: 'reproduzir',
        text: 'O que se faz primeiro numa revisão de código?',
        options: ['Reproduzir o bug e vê-lo acontecer', 'Reescrever a rota do zero', 'Apagar os testes que falham'],
        answer: 0,
        why: 'Ver o bug acontecer diz onde ele está e prova, depois, que o conserto funcionou.',
        step: 'Reproduza: veja o que a rota devolve',
      },
      {
        id: 'colunas',
        text: 'Por que listar as colunas no SELECT, em vez de tirar senha_hash da resposta?',
        options: ['Uma coluna sensível nova não vaza sozinha', 'A consulta fica mais rápida', 'O banco exige as colunas'],
        answer: 0,
        why: 'Tirar à mão protege só o campo que você lembrou; listar as colunas protege também o telefone e o que vier depois.',
        step: 'Escolha as colunas',
      },
    ],
  },
}

// --- Entrega 2: SQL injection ---

const sqlInjection: Stage = {
  id: 'sql-injection',
  title: 'SQL injection',
  statement: 'A busca de usuários cola o nome da URL no SQL. Engane a busca, e depois passe o nome como parâmetro.',
  rules: [
    "RN-3. GET /usuarios/busca?nome= acha o usuário pelo nome exato, e o nome nunca vira SQL: x' OR '1'='1 não acha ninguém.",
    "RN-4. Um nome com apóstrofo, como Joana D'Arc, é um nome como outro: a busca acha.",
  ],
  contract: [{ endpoint: 'GET /usuarios/busca?nome=Ana', output: '200 [{ "id": 1, "nome": "Ana", "email": "ana@exemplo.com" }]' }],
  steps: [
    {
      title: 'Reproduza: engane a busca',
      do: "Envie o projeto e clique em Testar agora: a busca pelo nome x' OR '1'='1, que ninguém tem, devolve todos os usuários.",
      learn:
        'A busca monta o SQL juntando texto com o nome que veio na URL. Se o nome contiver aspas, quem pediu passa a escrever pedaço do seu SQL: é uma [SQL injection](sql-injecao).',
      docs: ['sql-injecao'],
      check: { kind: 'request', path: INJECAO, status: 200 },
    },
    {
      title: 'Passe o nome como parâmetro',
      do: 'Em src/index.ts, troque a concatenação do nome por um parâmetro $1 (RN-3). A busca do ataque deve voltar vazia.',
      learn:
        'A defesa é nunca colar a entrada no texto do SQL. Escreva $1 onde o valor entra e passe o valor à parte, no segundo argumento de [db.query](db-query): o banco o trata sempre como dado. Tirar as aspas do nome também para o ataque, mas quebra nomes de verdade.',
      example: {
        file: 'modelo',
        code: String.raw`const cidade = url.searchParams.get('cidade') ?? ''

// Antes: a entrada vira parte do SQL.
//   "SELECT id, nome FROM clientes WHERE cidade = '" + cidade + "'"

// Depois: $1 marca o lugar e o valor vai à parte.
return Response.json(await env.db.query('SELECT id, nome FROM clientes WHERE cidade = $1', [cidade]))`,
        note: 'No seu caso: a tabela é usuarios, o filtro é nome, e saem id, nome e email.',
      },
      docs: ['sql-injecao', 'db-query'],
      check: { kind: 'request', path: INJECAO, status: 200, body: [] },
    },
    {
      ...ENVIE,
      learn: "Os testes do kit repetem o ataque e buscam a Ana. Escondido, a conferência busca a Joana D'Arc, cujo nome tem um apóstrofo.",
    },
  ],
  files: ['src/index.ts'],
  seed: SEED,
  tests: [
    { name: 'RN-3: o nome do ataque não acha ninguém', requests: [{ request: { path: INJECAO }, expect: { status: 200, body: [] } }] },
    { name: 'RN-3: a busca pela Ana acha a Ana', requests: [{ request: { path: busca('Ana') }, expect: { status: 200, body: [USUARIOS[0]] } }] },
  ],
  hidden: [
    {
      name: "RN-4: a busca acha a Joana D'Arc",
      requests: [{ request: { path: busca("Joana D'Arc") }, expect: { status: 200, body: [USUARIOS[2]] } }],
    },
  ],
  hints: [
    'Procure onde a entrada do usuário vira texto de SQL: um + juntando o nome à consulta.',
    'Escreva WHERE nome = $1 e passe [nome] no segundo argumento de env.db.query.',
    "Não tire as aspas do nome: Joana D'Arc tem uma, e a busca deixaria de achá-la. Com $1, o nome vai inteiro, como dado.",
  ],
  explanation:
    'Entrada de usuário nunca vira SQL, só parâmetro. Com $1, o banco sabe onde está o dado e não o lê como comando, e nenhum nome, com aspas ou sem, muda a consulta.',
  reference: ref(2),
  review: {
    concepts: ['sql-injecao', 'db-query'],
    questions: [
      {
        id: 'parametro',
        text: "Com WHERE nome = $1 e [nome], o que acontece com o nome x' OR '1'='1?",
        options: ['Vira só um nome, que ninguém tem', 'Vira SQL e lista todo mundo', 'O banco recusa a consulta com erro'],
        answer: 0,
        why: 'O valor de $1 vai à parte do SQL: o banco o compara como texto, sem ler as aspas como comando.',
        step: 'Passe o nome como parâmetro',
      },
      {
        id: 'aspas',
        text: 'Por que tirar as aspas do nome não resolve?',
        options: ["Quebra nomes de verdade, como Joana D'Arc", 'Porque as aspas deixam a consulta lenta', 'Porque o banco exige aspas'],
        answer: 0,
        why: 'Filtrar a entrada mexe no dado do usuário e deixa de fora quem tem apóstrofo no nome; o parâmetro não mexe em nada.',
        step: 'Passe o nome como parâmetro',
      },
    ],
  },
}

// --- Entrega 3: N+1 ---

const nMaisUm: Stage = {
  id: 'n-mais-um',
  title: 'N+1',
  statement: 'GET /pedidos busca os itens com uma consulta por pedido. Conte as consultas e traga todos os itens de uma vez.',
  rules: [
    'RN-5. GET /pedidos lista cada pedido com os seus itens ({ produto, qtd }), e um pedido sem itens vem com itens: [].',
    'RN-6. GET /pedidos faz no máximo 2 consultas, não importa quantos pedidos existam.',
  ],
  contract: [{ endpoint: 'GET /pedidos', output: '200 [{ "id": 1, "cliente": "Ana", "itens": [{ "produto": "Caneta", "qtd": 2 }, …] }, …]' }],
  steps: [
    {
      title: 'Reproduza: conte as consultas',
      do: 'Envie o projeto e clique em Testar agora: leia, junto da resposta de GET /pedidos, quantas consultas ela custou.',
      learn:
        'A lista busca os itens de cada pedido com uma consulta dentro de um laço: com 5 pedidos são 6 consultas, com 1000 são 1001. É o [N+1](n-mais-um), e passa em teste de caminho feliz porque a resposta está certa.',
      docs: ['n-mais-um'],
      check: { kind: 'request', path: '/pedidos', status: 200 },
    },
    {
      title: 'Busque todos os itens de uma vez',
      do: 'Em src/index.ts, busque os itens de todos os pedidos numa consulta só e agrupe por pedido_id (RN-6).',
      learn:
        'Peça os itens de todos os pedidos com WHERE coluna = ANY($1), passando a lista de ids, e agrupe em memória: são sempre 2 consultas. Um JOIN de pedidos com itens também faz poucas consultas, mas só traz o pedido que tem item.',
      example: {
        file: 'modelo',
        code: String.raw`const autores = await env.db.query('SELECT id, nome FROM autores ORDER BY id')

// Uma consulta para os livros de todos os autores da lista, não uma por autor.
const livros = await env.db.query('SELECT autor_id, titulo FROM livros WHERE autor_id = ANY($1)', [autores.map((a) => a.id)])

// Agrupe em memória: cada autor leva os seus livros, e quem não tem livro leva [].
return Response.json(autores.map((a) => ({ ...a, livros: livros.filter((l) => l.autor_id === a.id) })))`,
        note: 'No seu caso: pedidos e itens, ligados por pedido_id. Os itens saem como { produto, qtd }, sem pedido_id.',
      },
      docs: ['n-mais-um', 'db-query'],
      check: { kind: 'request', path: '/pedidos', status: 200, body: PEDIDOS_COM_ITENS, maxQueries: MAX_QUERIES },
    },
    {
      ...ENVIE,
      learn: 'O teste do kit conta as consultas de GET /pedidos. Escondido, a conferência lê a resposta inteira, com o pedido do Caio, que não tem itens.',
    },
  ],
  files: ['src/index.ts'],
  seed: SEED,
  tests: [
    {
      name: `RN-6: GET /pedidos faz no máximo ${MAX_QUERIES} consultas`,
      requests: [{ request: { path: '/pedidos' }, expect: { status: 200, maxQueries: MAX_QUERIES } }],
    },
  ],
  hidden: [
    {
      name: 'RN-5: cada pedido vem com os seus itens, e o do Caio com nenhum',
      requests: [{ request: { path: '/pedidos' }, expect: { status: 200, body: PEDIDOS_COM_ITENS } }],
    },
  ],
  hints: [
    'Procure uma consulta dentro de um laço: cada volta do for vai ao banco.',
    'Busque os pedidos, depois os itens de todos eles com WHERE pedido_id = ANY($1), passando os ids, e agrupe com filter.',
    'Comece pela lista de pedidos, e não por um JOIN com itens: o pedido do Caio não tem itens e precisa aparecer com itens: [].',
  ],
  explanation:
    'Uma consulta por linha vira milhares sob carga, e o teste de caminho feliz não vê. Buscar tudo de uma vez e agrupar em memória mantém o número de consultas fixo, seja qual for o tamanho da lista.',
  reference: ref(3),
  review: {
    concepts: ['n-mais-um', 'db-query'],
    questions: [
      {
        id: 'conta',
        text: 'Com 1000 pedidos, quantas consultas faz o código com N+1?',
        options: ['1001', '2', '1000'],
        answer: 0,
        why: 'Uma para a lista de pedidos e mais uma por pedido, dentro do laço.',
        step: 'Reproduza: conte as consultas',
      },
      {
        id: 'any',
        text: 'O que WHERE pedido_id = ANY($1) faz, com a lista de ids em $1?',
        options: ['Busca os itens de todos os pedidos da lista de uma vez', 'Busca os itens de um pedido qualquer', 'Busca os pedidos sem itens'],
        answer: 0,
        why: 'ANY compara pedido_id com cada id da lista: uma consulta só serve a todos os pedidos.',
        step: 'Busque todos os itens de uma vez',
      },
      {
        id: 'join',
        text: 'Por que um JOIN de pedidos com itens fez sumir o pedido do Caio?',
        options: ['O JOIN só traz pedidos que têm itens', 'O JOIN só traz 2 linhas', 'O JOIN ordena por cliente'],
        answer: 0,
        why: 'Um JOIN guarda só as linhas que casam dos dois lados: um pedido sem item não casa com nada.',
        step: 'Busque todos os itens de uma vez',
      },
    ],
  },
}

// --- Entrega 4: condição de corrida, com a mudança do cliente ---

const corrida: Stage = {
  id: 'corrida',
  title: 'Condição de corrida',
  statement: 'Duas compras do último item vendem duas vezes. Deixe o banco decidir a venda, e atenda a loja: a compra diz o estoque que sobrou.',
  rules: [
    'RN-7. Duas compras do último item ao mesmo tempo vendem uma vez: uma responde 201, a outra 409 em problem+json, e só uma compra fica gravada.',
    'RN-8. Mudança do cliente: a compra responde 201 com o estoque que sobrou, { "ok": true, "estoque": 0 }.',
  ],
  contract: [
    {
      endpoint: 'POST /produtos/:id/comprar',
      output: '201 { "ok": true, "estoque": 0 } (RN-8)',
      errors: '409 problem+json sem estoque (RN-7)',
    },
  ],
  steps: [
    {
      title: 'Ler, esperar, gravar',
      do: 'Leia POST /produtos/:id/comprar em src/index.ts: ele lê o estoque, espera e só então grava.',
      learn:
        'A compra lê o estoque, decide e só depois grava. Se duas compras do último item chegam juntas, as duas leem 1, as duas decidem vender e o item sai duas vezes. Uma requisição sozinha não mostra isso: são os testes do kit que mandam duas ao mesmo tempo.',
      check: { kind: 'request', ...COMPRAR, status: 201 },
    },
    {
      title: 'Deixe o banco decidir',
      do: 'Em src/index.ts, troque o ler-e-gravar por um UPDATE que só baixa o estoque se ele for maior que zero, com a compra na mesma transação (RN-7).',
      learn:
        'Faça o banco conferir e gravar numa operação só: [UPDATE](update-atomico) ... WHERE estoque > 0 RETURNING, com a compra na mesma [transação](db-transaction). Se nenhuma linha volta, acabou o estoque e a resposta é 409 em problem+json. A regra CHECK da tabela também barra o estoque negativo, mas como erro, e não como 409.',
      example: {
        file: 'modelo',
        code: String.raw`const [reserva] = await env.db.transaction(async (tx) => {
  // A condição e a baixa acontecem juntas, dentro do banco.
  const linhas = await tx.query('UPDATE ingressos SET vagas = vagas - 1 WHERE id = $1 AND vagas > 0 RETURNING id', [id])
  if (linhas.length) await tx.query('INSERT INTO reservas (ingresso_id) VALUES ($1)', [id])
  return linhas // vazia: esgotou, e nada foi gravado
})`,
        note: 'No seu caso: a tabela é produtos, a coluna é estoque, e a compra vai em compras (produto_id). Sem linha, responda o 409 que a rota já tem.',
      },
      docs: ['update-atomico', 'db-transaction'],
      check: { kind: 'file', path: 'src/index.ts', contains: ['estoque > 0'] },
    },
    {
      title: 'A mudança do cliente: o estoque que sobrou',
      do: 'A loja pediu: a compra responde 201 com o estoque que sobrou, { "ok": true, "estoque": 0 } (RN-8).',
      learn:
        'O [RETURNING](returning) do UPDATE devolve a linha como ficou depois da baixa. Peça RETURNING estoque e responda com ele, sem uma segunda consulta. Essa conferência vale a terceira estrela.',
      docs: ['returning'],
      check: { kind: 'file', path: 'src/index.ts', contains: ['RETURNING estoque'] },
    },
    {
      ...ENVIE,
      learn:
        'O teste do kit manda duas compras do último item ao mesmo tempo e conta as compras gravadas. Escondido, a conferência lê o que a segunda compra respondeu.',
    },
  ],
  files: ['src/index.ts'],
  seed: SEED,
  tests: [
    {
      name: 'RN-7: duas compras do último item vendem uma vez',
      requests: [{ request: COMPRAR }, { request: COMPRAR }],
      db: { sql: 'SELECT count(*)::int AS n FROM compras', rows: [{ n: 1 }] },
    },
  ],
  hidden: [
    {
      name: 'RN-7: a segunda compra do último item responde 409 em problem+json',
      requests: [
        { request: COMPRAR, expect: { status: 201 } },
        { request: COMPRAR, expect: SEM_ESTOQUE },
      ],
    },
  ],
  change: [
    {
      name: 'RN-8: a compra responde com o estoque que sobrou',
      requests: [{ request: COMPRAR, expect: { status: 201, body: { ok: true, estoque: 0 } } }],
    },
  ],
  hints: [
    'Procure onde o código lê um dado, decide e depois grava o mesmo dado: entre a leitura e a gravação, outra compra passa.',
    'Troque a leitura e a gravação por UPDATE produtos SET estoque = estoque - 1 WHERE id = $1 AND estoque > 0 RETURNING estoque, e registre a compra na mesma transação.',
    'Sem o AND estoque > 0, a regra CHECK barra a segunda venda com um erro 500. Com ele, nenhuma linha volta, e a rota responde o 409. Responda o 201 com o estoque do RETURNING.',
  ],
  explanation:
    'Ler e depois gravar precisa ser uma operação atômica. Com a condição no UPDATE, o banco decide quem leva o último item, e quem chega depois recebe um 409 claro, e não um erro.',
  reference: ref(4),
  review: {
    concepts: ['update-atomico', 'returning', 'db-transaction'],
    questions: [
      {
        id: 'corrida',
        text: 'Por que ler o estoque e gravar depois vende o último item duas vezes?',
        options: ['As duas compras leem 1 antes de qualquer uma gravar', 'O banco perde uma das gravações', 'O estoque começa negativo'],
        answer: 0,
        why: 'Entre a leitura e a gravação de uma compra, a outra também lê: as duas veem 1 e as duas vendem.',
        step: 'Ler, esperar, gravar',
      },
      {
        id: 'condicao',
        text: 'O que o AND estoque > 0 no UPDATE garante?',
        options: ['A baixa só acontece se ainda houver estoque', 'O estoque nunca chega a zero', 'A compra fica mais rápida'],
        answer: 0,
        why: 'O banco confere e grava de uma vez: quem chega sem estoque não altera linha nenhuma e recebe o 409.',
        step: 'Deixe o banco decidir',
      },
      {
        id: 'check',
        text: 'Sem o AND estoque > 0, a regra CHECK (estoque >= 0) já barra a segunda venda. Por que não basta?',
        options: ['A segunda compra recebe 500, e não 409', 'O CHECK não vale dentro de uma transação', 'O CHECK apaga a compra gravada'],
        answer: 0,
        why: 'O CHECK impede o dado errado, mas como um erro: o cliente recebe 500 em vez de saber que acabou o estoque.',
        step: 'Deixe o banco decidir',
      },
    ],
  },
}

/** The buggy project the player starts from. */
export const revisaoStarter: Project = { id: 'revisao', framework: 'fetch', files: project(0) }

export const revisaoCourse: ProjectCourse = {
  id: 'revisao',
  title: 'Revisão de código',
  summary: 'Depois da Lista de tarefas: ache e corrija os problemas de uma API pronta, como vazamento de dados e N+1.',
  stages: [vazamento, sqlInjection, nMaisUm, corrida],
  starter: revisaoStarter,
  after: 'tarefas',
}
