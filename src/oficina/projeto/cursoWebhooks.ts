// Projeto "Webhooks" of the Oficina (issue #187): a payment API that warns a store through a queue of deliveries (outbox),
// signs each one with HMAC, and retries with exponential backoff. The store is the game's (receptor.ts), behind env.fetch.
// Every step that writes code shows the whole file to type, taken from the reference, so typing the steps in order ends at the reference.

import type { RequestSpec, TestCase, TestStep } from '../exercise'
import { HTTP } from './cursoBancoRef'
import { ENV, PAGAMENTO, referencia } from './cursoWebhooksRef'
import type { Framework } from './project'
import { LOJA } from './receptor'
import type { GuidedStep, ProjectCourse, Stage } from './stage'

const pagar = (url_notificacao: string, valor_centavos = 1500): RequestSpec => ({
  method: 'POST',
  path: '/pagamentos',
  body: { valor_centavos, url_notificacao },
})
const pago = (url: string): TestStep => ({ request: pagar(url), expect: { status: 201 } })
const PROCESSAR: RequestSpec = { method: 'POST', path: '/entregas/processar' }
const processa = (body?: unknown): TestStep => ({ request: PROCESSAR, expect: { status: 200, body } })

/** The deliveries a payment queued, apart from the ones stage 3's seed plants. */
const doPagamento = (colunas: string) => `SELECT ${colunas} FROM entregas WHERE corpo::jsonb->>'tipo' = 'pagamento.aprovado' ORDER BY id`
/** One seeded delivery, by the `tipo` in its body. */
const semeada = (tipo: string, colunas = 'status, tentativas') => `SELECT ${colunas} FROM entregas WHERE corpo::jsonb->>'tipo' = '${tipo}'`
/** How long until the next attempt, in a window that allows for the time the test itself takes. */
const espera = (segundos: number) => `proxima_em - now() BETWEEN interval '${segundos - 1} seconds' AND interval '${segundos} seconds' AS na_hora`

// Stage 3's seed: deliveries that already failed, due now, and one still waiting.
const SEED = `INSERT INTO entregas (url, corpo, tentativas, proxima_em) VALUES
  ('${LOJA}/fora-do-ar', '{"tipo":"teste.terceira"}', 2, now() - interval '1 second'),
  ('${LOJA}/fora-do-ar', '{"tipo":"teste.ultima"}', 4, now() - interval '1 second'),
  ('${LOJA}/webhooks', '{"tipo":"teste.volta"}', 2, now() - interval '1 second'),
  ('${LOJA}/webhooks', '{"tipo":"teste.espera"}', 1, now() + interval '1 minute')`

const DIGITE = 'Os comentários (// …) explicam o código: digitá-los é opcional.'

/** The step's file as the reference has it after `stage`, as the code to type, in each framework. */
function digite(stage: number, file: string, note?: string): Pick<GuidedStep, 'file' | 'example' | 'byFramework'> {
  const example = (framework: Framework) => ({ file, code: referencia(framework, stage)[file], exact: true, note: note ?? DIGITE })
  return { file, example: example('hono'), byFramework: { fetch: { example: example('fetch') } } }
}

/** Merges per-framework overrides into what `digite` gives. */
const comFetch = (base: ReturnType<typeof digite>, fetch: Partial<GuidedStep>): ReturnType<typeof digite> => ({
  ...base,
  byFramework: { fetch: { ...base.byFramework?.fetch, ...fetch } },
})

// --- Stage 1: the payment and its warning, queued together ---

const PASSOS_FILA: GuidedStep[] = [
  {
    title: 'O que é um webhook',
    do: 'Leia o exemplo: é o caminho de um aviso, do pagamento até a loja. Nada para digitar ainda.',
    learn:
      'Um [webhook](webhook) é a sua API avisando outro sistema que algo aconteceu: um POST para a URL que ele cadastrou. Aqui, quando um pagamento é aprovado, a API avisa a loja em url_notificacao. O aviso não sai na hora: entra numa fila no banco, e outra rota entrega o que estiver na fila.',
    example: {
      code: String.raw`// 1. POST /pagamentos
// grava o pagamento e uma entrega pendente, juntos: 201

// 2. POST /entregas/processar (etapa 2)
// manda o aviso para a loja, assinado: { entregues: 1 }

// 3. A loja recusou? (etapa 3)
// tenta de novo, cada vez esperando mais`,
      note: 'Se a loja estiver fora do ar, o pagamento continua aprovado: o aviso espera na fila.',
    },
    docs: ['webhook', 'outbox'],
  },
  {
    title: 'O que já vem pronto',
    do: 'Clique em Abrir src/env.ts e leia; depois abra src/pagamento.ts e src/http.ts. Você vai usar os três, não editá-los.',
    learn:
      'O jogo bloqueia a internet, então src/env.ts entrega um [env.fetch](loja-exemplo) que só alcança uma loja de teste, e o WEBHOOK_SEGREDO combinado com ela. src/pagamento.ts confere o corpo de POST /pagamentos e lança um [ErroHttp](http-helpers) 400 quando falta algo.',
    file: 'src/env.ts',
    example: {
      file: 'modelo',
      code: String.raw`import { lerPagamento } from './pagamento'

// Dentro da rota: os dados já conferidos, ou um 400 em problem+json.
const { valor_centavos, url_notificacao } = await lerPagamento(req)`,
      note: 'Você só vai importar essas funções; não precisa editar os arquivos.',
    },
    docs: ['loja-exemplo', 'env', 'http-helpers'],
  },
  {
    title: 'As tabelas pagamentos e entregas',
    do: 'Clique em Abrir migrations/001_webhooks.sql, digite o código abaixo e clique em Aplicar migrações.',
    learn:
      'entregas é a fila: cada linha é um aviso, com para onde vai, o corpo e o status. O corpo fica guardado como texto, exatamente como vai sair, porque a assinatura da etapa 2 é feita sobre esses bytes. tentativas e proxima_em só entram em uso na etapa 3, quando a API tentar de novo.',
    ...digite(1, 'migrations/001_webhooks.sql', 'Os comentários (-- …) explicam o código: digitá-los é opcional.'),
    docs: ['sql-migracao'],
    check: {
      kind: 'file',
      path: 'migrations/001_webhooks.sql',
      contains: [
        'CREATE TABLE pagamentos',
        'CREATE TABLE entregas',
        'corpo text NOT NULL',
        "status text NOT NULL DEFAULT 'pendente'",
        'proxima_em timestamptz',
      ],
    },
  },
  {
    title: 'Pagamento e aviso na mesma transação',
    do: 'Clique em Abrir src/db/entregas.ts e digite criarPagamento.',
    learn:
      'criarPagamento grava o pagamento e a entrega dentro de [db.transaction](db-transaction): ou os dois ficam, ou nenhum. É o padrão [outbox](outbox): se a API avisasse a loja antes de gravar, uma falha no meio deixaria um aviso de pagamento que não existe. O evento vira texto com JSON.stringify e entra pela fila.',
    ...digite(1, 'src/db/entregas.ts'),
    docs: ['outbox', 'db-transaction', 'returning'],
    check: {
      kind: 'file',
      path: 'src/db/entregas.ts',
      contains: ['export async function criarPagamento', 'db.transaction(async (tx) =>', 'INSERT INTO pagamentos', 'INSERT INTO entregas'],
    },
  },
  {
    title: 'A rota POST /pagamentos',
    do: 'Clique em Abrir src/routes/pagamentos.ts e digite a rota.',
    learn:
      'A rota lê os dados com lerPagamento, chama criarPagamento e responde 201 com o pagamento. Ela não fala com a loja: quem entrega é outra rota, na etapa 2.',
    ...comFetch(digite(1, 'src/routes/pagamentos.ts'), {
      docs: ['fetch-json'],
      check: {
        kind: 'file',
        path: 'src/routes/pagamentos.ts',
        contains: ['export async function pagamentos', 'await lerPagamento(req)', 'await criarPagamento(env.db'],
      },
    }),
    docs: ['hono-json', 'hono-rotas'],
    check: {
      kind: 'file',
      path: 'src/routes/pagamentos.ts',
      contains: ["pagamentos.post('/'", 'await lerPagamento(c.req.raw)', 'await criarPagamento(c.env.db'],
    },
  },
  {
    title: 'Ligue a rota e veja a fila',
    do: 'Em src/index.ts, troque o conteúdo pelo código abaixo e clique em Testar agora: o pagamento responde 201.',
    learn:
      '[app.route](hono-route) liga /pagamentos ao roteador, e [app.onError](hono-erros) responde o 400 dos dados inválidos. Depois, na aba Banco, abra a tabela entregas: o aviso está lá, pendente, esperando quem o entregue.',
    ...comFetch(digite(1, 'src/index.ts'), {
      learn:
        'O index separa o caminho, chama a função do recurso e envolve tudo num [try/catch](erro-lancado): o deErro responde o 400 dos dados inválidos. Depois, na aba Banco, abra a tabela entregas: o aviso está lá, pendente, esperando quem o entregue.',
      docs: ['fetch-rotear', 'erro-lancado'],
    }),
    docs: ['hono-route', 'hono-erros'],
    check: {
      kind: 'request',
      method: 'POST',
      path: '/pagamentos',
      send: { body: pagar(`${LOJA}/webhooks`).body },
      status: 201,
      body: { valor_centavos: 1500 },
    },
  },
]

// --- Stage 2: sign and deliver ---

const PASSOS_ASSINAR: GuidedStep[] = [
  {
    title: 'Por que assinar',
    do: 'Leia o exemplo: é o que a loja confere em cada aviso. Nada para digitar ainda.',
    learn:
      'A URL da loja é pública: qualquer um pode mandar um POST dizendo "pagamento aprovado". Por isso a API [assina](hmac-webhook) o corpo com um segredo que só ela e a loja conhecem, e manda a assinatura num cabeçalho. A loja refaz a conta com o mesmo segredo: se der igual, o aviso é seu e ninguém mexeu no corpo.',
    example: {
      code: String.raw`// POST https://loja.exemplo/webhooks
// X-Webhook-Id: 1
// X-Webhook-Signature: sha256=5d3f…   <- HMAC-SHA256 do corpo, com WEBHOOK_SEGREDO
// { "tipo": "pagamento.aprovado", "pagamento": { "id": 1, "valor_centavos": 1500 } }
//
// A loja calcula o HMAC do corpo que recebeu. Bateu: 200. Não bateu: 401.`,
      note: 'O segredo nunca viaja: só a assinatura, que não deixa descobrir o segredo.',
    },
    docs: ['hmac-webhook'],
  },
  {
    title: 'Assinar com HMAC',
    do: 'Clique em Abrir src/assinatura.ts e digite assinar(segredo, corpo).',
    learn:
      '[crypto.subtle](subtle-sign) é a criptografia que já vem no navegador e no servidor. importKey transforma o segredo numa chave HMAC-SHA256, e sign calcula a assinatura do corpo, em bytes. A última linha escreve cada byte com dois dígitos hexadecimais, o formato que a loja espera.',
    ...digite(2, 'src/assinatura.ts'),
    docs: ['subtle-sign', 'hmac-webhook'],
    check: {
      kind: 'file',
      path: 'src/assinatura.ts',
      contains: ['export async function assinar', "crypto.subtle.importKey('raw'", "hash: 'SHA-256'", "crypto.subtle.sign('HMAC'", "padStart(2, '0')"],
    },
  },
  {
    title: 'Ler e marcar a fila',
    do: 'Em src/db/entregas.ts, acrescente entregasVencidas, marcarEntregue e marcarFalhou, como no código abaixo.',
    learn:
      'entregasVencidas pega até 10 entregas pendentes cuja hora chegou, das mais antigas para as mais novas. Depois de cada envio, marcarEntregue ou marcarFalhou grava o resultado e conta a tentativa. Com LIMIT, uma fila enorme é entregue aos poucos, sem travar a rota.',
    ...digite(2, 'src/db/entregas.ts'),
    docs: ['db-query', 'select-colunas'],
    check: {
      kind: 'file',
      path: 'src/db/entregas.ts',
      contains: [
        'export async function entregasVencidas',
        "WHERE status = 'pendente' AND proxima_em <= now()",
        'export async function marcarEntregue',
        'export async function marcarFalhou',
      ],
    },
  },
  {
    title: 'Mandar o aviso',
    do: 'Clique em Abrir src/webhooks.ts e digite enviar e processarEntregas.',
    learn:
      'enviar assina o corpo e faz o POST com [env.fetch](fetch-enviar), levando o id e a assinatura nos cabeçalhos. [resposta.ok](fetch-enviar) é true para qualquer status 2xx: só então o aviso conta como entregue. processarEntregas passa pela fila e devolve quantos foram entregues e quantos falharam.',
    ...digite(2, 'src/webhooks.ts'),
    docs: ['fetch-enviar', 'loja-exemplo'],
    check: {
      kind: 'file',
      path: 'src/webhooks.ts',
      contains: [
        'await assinar(env.WEBHOOK_SEGREDO, entrega.corpo)',
        'await env.fetch(entrega.url',
        "'X-Webhook-Id': String(entrega.id)",
        "'X-Webhook-Signature': 'sha256=' + assinatura",
        'return resposta.ok',
        'export async function processarEntregas',
      ],
    },
  },
  {
    title: 'A rota POST /entregas/processar',
    do: 'Clique em Abrir src/routes/entregas.ts e digite a rota.',
    learn:
      'Em produção, quem esvazia a fila é um agendador (cron) que chama a entrega a cada poucos segundos, longe da requisição do cliente. No jogo, o agendador é você: cada POST /entregas/processar é uma passada pela fila.',
    ...comFetch(digite(2, 'src/routes/entregas.ts'), {
      check: {
        kind: 'file',
        path: 'src/routes/entregas.ts',
        contains: ['export async function entregas', "acao !== 'processar'", 'await processarEntregas(env)'],
      },
    }),
    docs: ['outbox'],
    check: { kind: 'file', path: 'src/routes/entregas.ts', contains: ["entregas.post('/processar'", 'await processarEntregas(c.env)'] },
  },
  {
    title: 'Ligue a rota e entregue',
    do: 'Em src/index.ts, troque o conteúdo pelo código abaixo e clique em Testar agora: um pagamento, e a entrega dele chega à loja.',
    learn:
      'O Console mostra o que a loja respondeu: 200 quando a assinatura confere. Na aba Requisição, crie um pagamento com url_notificacao https://loja.exemplo/fora-do-ar e processe a fila: a loja responde 503, e a entrega fica como falhou, para sempre. A etapa 3 resolve isso.',
    ...digite(2, 'src/index.ts'),
    docs: ['loja-exemplo'],
    check: { kind: 'request', method: 'POST', path: '/entregas/processar', status: 200, before: [pago(`${LOJA}/webhooks`)] },
  },
]

// --- Stage 3: try again, waiting longer each time ---

const PASSOS_BACKOFF: GuidedStep[] = [
  {
    title: 'Tentar de novo, esperando mais',
    do: 'Leia o exemplo: é o que a API vai fazer com uma loja instável. Nada para digitar ainda.',
    learn:
      'Loja fora do ar costuma voltar em segundos, então desistir na primeira falha perde avisos. Tentar de novo na hora também é ruim: a loja que caiu por excesso de requisições recebe mais. O [backoff exponencial](backoff) espera o dobro a cada falha e, depois de algumas, desiste.',
    example: {
      code: String.raw`// tentativa 1  falhou -> espera 2 s
// tentativa 2  falhou -> espera 4 s
// tentativa 3  falhou -> espera 8 s
// tentativa 4  falhou -> espera 16 s
// tentativa 5  falhou -> desiste: status 'falhou'`,
      note: 'A espera fica no banco, em proxima_em: entregasVencidas só pega o que já venceu.',
    },
    docs: ['backoff'],
  },
  {
    title: 'Reagendar no banco',
    do: 'Em src/db/entregas.ts, acrescente reagendar(db, id, segundos) no fim do arquivo.',
    learn:
      'reagendar conta a tentativa e põe proxima_em daqui a alguns segundos. [make_interval](make-interval) transforma os segundos num intervalo que o Postgres soma a now(). Enquanto a hora não chega, entregasVencidas não devolve a entrega.',
    ...digite(3, 'src/db/entregas.ts'),
    docs: ['make-interval'],
    check: { kind: 'file', path: 'src/db/entregas.ts', contains: ['export async function reagendar', 'proxima_em = now() + make_interval(secs => $2)'] },
  },
  {
    title: 'Backoff em processarEntregas',
    do: 'Em src/webhooks.ts, troque processarEntregas pelo código abaixo e importe reagendar.',
    learn:
      'Sem rede, env.fetch lança um erro em vez de responder: [.catch](promise-catch) o transforma em false, uma tentativa que falhou. Antes da 5ª falha, reagendar espera 2 elevado ao número de tentativas: 2, 4, 8 e 16 segundos. Na 5ª, marcarFalhou desiste.',
    ...digite(3, 'src/webhooks.ts'),
    docs: ['promise-catch', 'backoff'],
    check: {
      kind: 'file',
      path: 'src/webhooks.ts',
      contains: [
        'export const MAX_TENTATIVAS = 5',
        'enviar(env, entrega).catch(() => false)',
        'if (tentativas >= MAX_TENTATIVAS)',
        'reagendar(env.db, entrega.id, 2 ** tentativas)',
      ],
    },
  },
  {
    title: 'Veja o backoff acontecer',
    do: 'Clique em Testar agora: um aviso para um endereço que não existe falha sem derrubar a rota. Depois, na aba Requisição, crie um pagamento com url_notificacao https://loja.exemplo/instavel e processe a fila algumas vezes.',
    learn:
      'A loja instável recusa as duas primeiras tentativas de cada aviso. O Console mostra cada recusa, e a tabela entregas mostra tentativas e proxima_em crescendo. Processar antes da hora não manda nada; depois de 2 e de 4 segundos, a terceira tentativa chega.',
    docs: ['loja-exemplo', 'backoff'],
    check: { kind: 'request', method: 'POST', path: '/entregas/processar', status: 200, before: [pago('https://outra.exemplo/webhooks')] },
  },
]

// --- Tests ---

const testesFila: TestCase[] = [
  {
    name: 'o pagamento responde 201 e põe o aviso na fila',
    sequential: true,
    requests: [{ request: pagar(`${LOJA}/webhooks`), expect: { status: 201, body: { id: 1, valor_centavos: 1500 } } }],
    db: {
      sql: doPagamento('url, status, tentativas, corpo::jsonb AS corpo'),
      rows: [{ url: `${LOJA}/webhooks`, status: 'pendente', tentativas: 0, corpo: { tipo: 'pagamento.aprovado', pagamento: { id: 1, valor_centavos: 1500 } } }],
    },
  },
  {
    name: 'dados inválidos respondem 400 e não gravam nada',
    sequential: true,
    requests: [
      { request: pagar(`${LOJA}/webhooks`, 0), expect: { status: 400, body: { status: 400, title: 'Dados inválidos' } } },
      { request: pagar('http://loja.exemplo/webhooks'), expect: { status: 400 } },
    ],
    db: { sql: 'SELECT count(*)::int AS n FROM pagamentos', rows: [{ n: 0 }] },
  },
  {
    name: 'rota inexistente responde 404',
    requests: [{ request: { path: '/inexistente' }, expect: { status: 404, body: { status: 404 } } }],
  },
]

const testesEntrega: TestCase[] = [
  {
    name: 'a entrega chega à loja com a assinatura certa',
    sequential: true,
    requests: [pago(`${LOJA}/webhooks`), processa()],
    db: { sql: doPagamento('status, tentativas'), rows: [{ status: 'entregue', tentativas: 1 }] },
  },
  {
    name: 'uma entrega feita não sai de novo',
    sequential: true,
    requests: [pago(`${LOJA}/webhooks`), processa(), processa({ entregues: 0, falharam: 0 })],
  },
]

const checklist = (fila: boolean): Stage['checklist'] => [
  { id: 'sql-parametrizado' },
  { id: 'camadas' },
  { id: 'sem-select-estrela' },
  { id: 'transacao' },
  { id: 'problem-json', request: fila ? pagar('nada') : { ...PROCESSAR, method: 'GET' } },
]

const fila: Stage = {
  id: 'fila',
  title: 'O aviso na fila',
  statement: 'Crie POST /pagamentos: grave o pagamento e, na mesma transação, uma entrega pendente para url_notificacao.',
  steps: PASSOS_FILA,
  files: ['src/index.ts', 'src/env.ts', 'src/http.ts', 'src/pagamento.ts', 'src/db/entregas.ts', 'src/routes/pagamentos.ts', 'migrations/001_webhooks.sql'],
  tests: testesFila,
  checklist: checklist(true),
  hints: [
    'A migração cria pagamentos (id, valor_centavos, url_notificacao) e entregas (id, url, corpo text, status com DEFAULT pendente, tentativas, proxima_em).',
    'Em src/db/entregas.ts, criarPagamento usa db.transaction: INSERT INTO pagamentos … RETURNING id, valor_centavos, e depois INSERT INTO entregas (url, corpo) com JSON.stringify do evento.',
    "O evento é { tipo: 'pagamento.aprovado', pagamento }. A rota chama lerPagamento, depois criarPagamento, e responde 201 com o pagamento.",
  ],
  explanation:
    'Gravar o pagamento e o aviso na mesma transação é o padrão outbox: o aviso nunca se perde e nunca fala de um pagamento que não existe. ' +
    'Avisar a loja dentro da requisição do cliente faria o cliente esperar pela loja, e uma loja fora do ar derrubaria o pagamento. ' +
    'Com a fila no banco, o pagamento responde na hora, e a entrega acontece depois, quantas vezes for preciso.',
  reference: { hono: referencia('hono', 1), fetch: referencia('fetch', 1) },
}

const assinar: Stage = {
  id: 'assinar',
  title: 'Assinar e entregar',
  statement: 'Crie POST /entregas/processar: mande cada entrega pendente para a loja com env.fetch, assinada com HMAC-SHA256.',
  steps: PASSOS_ASSINAR,
  files: [...fila.files, 'src/assinatura.ts', 'src/webhooks.ts', 'src/routes/entregas.ts'],
  tests: [
    ...testesFila,
    ...testesEntrega,
    {
      name: 'loja fora do ar: a entrega fica como falhou',
      sequential: true,
      requests: [pago(`${LOJA}/fora-do-ar`), processa({ entregues: 0, falharam: 1 })],
      db: { sql: doPagamento('status, tentativas'), rows: [{ status: 'falhou', tentativas: 1 }] },
    },
  ],
  checklist: checklist(false),
  hints: [
    "assinar importa o segredo com crypto.subtle.importKey('raw', …, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']) e assina o corpo com crypto.subtle.sign('HMAC', chave, bytes). Os bytes do texto vêm de new TextEncoder().encode(texto).",
    "A loja espera o cabeçalho X-Webhook-Signature com 'sha256=' e a assinatura em hexadecimal, e o X-Webhook-Id com o id da entrega. Assine com env.WEBHOOK_SEGREDO o mesmo texto que vai no body.",
    "entregasVencidas faz SELECT id, url, corpo, tentativas FROM entregas WHERE status = 'pendente' AND proxima_em <= now(). Com resposta.ok, marcarEntregue; senão, marcarFalhou.",
  ],
  explanation:
    'O HMAC prova duas coisas de uma vez: o aviso veio de quem conhece o segredo, e o corpo chegou como saiu. ' +
    'Por isso a assinatura é feita sobre os bytes exatos que vão no body, guardados na fila, e não sobre um objeto que pode virar outro texto. ' +
    'O GitHub, o Stripe e o Mercado Pago assinam os webhooks do mesmo jeito; em produção, cada loja tem o próprio segredo.',
  reference: { hono: referencia('hono', 2), fetch: referencia('fetch', 2) },
}

const backoff: Stage = {
  id: 'backoff',
  title: 'Tentar de novo com backoff',
  statement: 'Quando a loja falhar, tente de novo esperando 2, 4, 8 e 16 segundos; na 5ª falha, desista.',
  steps: PASSOS_BACKOFF,
  files: assinar.files,
  seed: SEED,
  tests: [
    ...testesFila,
    ...testesEntrega,
    {
      name: 'loja instável: espera 2 segundos e não tenta antes da hora',
      sequential: true,
      requests: [pago(`${LOJA}/instavel`), processa(), processa()],
      db: { sql: doPagamento('status, tentativas, ' + espera(2)), rows: [{ status: 'pendente', tentativas: 1, na_hora: true }] },
    },
    {
      name: 'a espera dobra a cada falha',
      requests: [processa()],
      db: { sql: semeada('teste.terceira', 'status, tentativas, ' + espera(8)), rows: [{ status: 'pendente', tentativas: 3, na_hora: true }] },
    },
    {
      name: 'na 5ª falha, desiste',
      requests: [processa()],
      db: { sql: semeada('teste.ultima'), rows: [{ status: 'falhou', tentativas: 5 }] },
    },
    {
      name: 'na hora certa, tenta de novo e entrega; antes dela, não',
      requests: [processa({ entregues: 1, falharam: 2 })],
      db: {
        sql: "SELECT corpo::jsonb->>'tipo' AS tipo, status, tentativas FROM entregas WHERE corpo LIKE '%teste.v%' OR corpo LIKE '%teste.e%' ORDER BY id",
        rows: [
          { tipo: 'teste.volta', status: 'entregue', tentativas: 3 },
          { tipo: 'teste.espera', status: 'pendente', tentativas: 1 },
        ],
      },
    },
    {
      name: 'sem rede, a tentativa falha e fica para depois',
      sequential: true,
      requests: [pago('https://outra.exemplo/webhooks'), processa()],
      db: { sql: doPagamento('status, tentativas'), rows: [{ status: 'pendente', tentativas: 1 }] },
    },
  ],
  checklist: checklist(false),
  hints: [
    'Hoje uma falha vira falhou na hora. Em vez disso, conte a tentativa e marque proxima_em para mais tarde: entregasVencidas já ignora o que não venceu.',
    'reagendar faz UPDATE entregas SET tentativas = tentativas + 1, proxima_em = now() + make_interval(secs => $2) WHERE id = $1. A espera é 2 ** tentativas, com tentativas = entrega.tentativas + 1.',
    'Com tentativas >= MAX_TENTATIVAS (5), chame marcarFalhou em vez de reagendar. E envolva o envio com .catch(() => false): sem rede, env.fetch lança um erro.',
  ],
  explanation:
    'O backoff exponencial dá tempo à loja para voltar sem bombardeá-la enquanto ela se recupera, e o limite de tentativas impede que um aviso morto fique na fila para sempre. ' +
    'Em produção, soma-se um pouco de acaso à espera (jitter), para que mil avisos que falharam juntos não voltem todos no mesmo segundo. ' +
    'Como um aviso pode chegar mais de uma vez (a loja recebeu, mas a resposta se perdeu), a loja usa o X-Webhook-Id para ignorar repetidos.',
  reference: { hono: referencia('hono', 3), fetch: referencia('fetch', 3) },
}

export const cursoWebhooks: ProjectCourse = {
  baseFiles: { 'src/http.ts': HTTP, 'src/env.ts': ENV, 'src/pagamento.ts': PAGAMENTO },
  id: 'webhooks',
  title: 'Webhooks',
  summary: 'Depois do básico: avisar outro sistema por webhook, com fila no banco, assinatura HMAC e novas tentativas com backoff.',
  stages: [fila, assinar, backoff],
}
