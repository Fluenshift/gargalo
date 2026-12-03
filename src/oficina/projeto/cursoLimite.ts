// Projeto "Rate limit" of the Oficina (issue #186): a token bucket per client, kept in Postgres, answering 429 with Retry-After.
// The client is identified by an API key header (X-Api-Key): no login to build first, and the same in both frameworks.
// Every step that writes code shows the whole file to type, taken from the reference, so typing the steps in order ends at the reference.

import type { RequestSpec, TestStep } from '../exercise'
import { HTTP } from './cursoBancoRef'
import { FRASE, limite, referencia } from './cursoLimiteRef'
import type { Framework } from './project'
import type { GuidedStep, ProjectCourse, Stage } from './stage'

const chave = (cliente: string) => ({ 'X-Api-Key': cliente })
const frase = (cliente: string): RequestSpec => ({ path: '/frase', headers: chave(cliente) })
const passa = (cliente: string): TestStep => ({ request: frase(cliente), expect: { status: 200, body: FRASE } })
/** The bucket holds 5 tokens: five requests in a row pass. */
const cinco = (cliente: string) => Array.from({ length: 5 }, () => passa(cliente))
/** The same five, unchecked: "Testar agora" replays them on the dev database, where the player may have spent tokens already. */
const gastaCinco = (cliente: string): TestStep[] => Array.from({ length: 5 }, () => ({ request: frase(cliente) }))
// One token comes back every 12 s, so an empty bucket asks to wait 12 s (rounded up from a hair less).
// The wait shrinks with wall-clock time, so a slow machine that takes over a second gets 11: both pass.
const LIMITE_429 = { status: 429, headers: { 'Retry-After': ['12', '11'] }, body: { status: 429, title: 'Muitas requisições' } }

// Stage 1's seed: a client who emptied the bucket a minute ago (it has refilled), and one with half a token left right now.
const SEED = "INSERT INTO baldes (cliente, fichas, atualizado_em) VALUES ('esperou', 0, now() - interval '1 minute'), ('meia-ficha', 0.5, now())"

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

// --- Stage 1: the bucket in the database, and the 429 ---

const PASSOS_BALDE: GuidedStep[] = [
  {
    title: 'O que é um token bucket',
    do: 'Leia o exemplo: é o que GET /frase vai responder. Nada para digitar ainda.',
    learn:
      'Um rate limit protege a API de um cliente que manda requisições demais. No [token bucket](token-bucket), cada cliente tem um balde de fichas: cada requisição gasta uma, e as fichas voltam aos poucos com o tempo. Balde vazio, a API responde [429](status-429) com o cabeçalho [Retry-After](retry-after), que diz em quantos segundos tentar de novo. O cliente se identifica por uma chave de API no cabeçalho X-Api-Key.',
    example: {
      code: String.raw`// Balde de 5 fichas; uma ficha volta a cada 12 segundos.
// GET /frase  X-Api-Key: ana   -> 200  (sobram 4 fichas)
// ... mais 4 vezes             -> 200  (sobram 0)
// GET /frase  X-Api-Key: ana   -> 429  Retry-After: 12
// GET /frase  X-Api-Key: bia   -> 200  (a Bia tem o próprio balde)
// 12 segundos depois, a Ana    -> 200  (voltou uma ficha)`,
      note: 'O balde mora no banco, numa tabela: a conta continua certa mesmo com vários servidores atendendo a mesma API.',
    },
    docs: ['token-bucket', 'status-429', 'retry-after'],
  },
  {
    title: 'O que já vem pronto',
    do: 'Clique em Abrir src/http.ts e leia; depois abra src/env.ts. Você vai usar os dois, não editá-los.',
    learn:
      'O curso começa com dois arquivos prontos, para você focar no balde. [ErroHttp e problema](http-helpers) montam erros em problem+json, e deErro transforma qualquer erro lançado numa resposta. src/env.ts diz o que o app recebe de fora: só o banco, em [env.db](env), com query e transaction.',
    file: 'src/http.ts',
    example: {
      file: 'modelo',
      code: String.raw`import { ErroHttp, problema } from './http'

// Lançar: o deErro responde 401 em problem+json.
throw new ErroHttp(401, 'Chave ausente')
// Ou montar a resposta você mesmo, para acrescentar um cabeçalho antes de devolver.
const resposta = problema(429, 'Muitas requisições')`,
      note: 'Você só vai importar essas funções; não precisa editar os arquivos.',
    },
    docs: ['http-helpers', 'env', 'problem-json'],
  },
  {
    title: 'A tabela baldes',
    do: 'Clique em Abrir migrations/001_baldes.sql, digite o código abaixo e clique em Aplicar migrações.',
    learn:
      'Cada linha é o balde de um cliente: a chave dele, quantas fichas sobraram e quando o balde foi contado pela última vez. As fichas são double precision porque voltam aos poucos: depois de 6 segundos, o balde ganha meia ficha. Com o momento da última conta, a API calcula quanto encheu sem precisar de um relógio rodando.',
    ...digite(1, 'migrations/001_baldes.sql', 'Os comentários (-- …) explicam o código: digitá-los é opcional.'),
    docs: ['sql-migracao'],
    check: {
      kind: 'file',
      path: 'migrations/001_baldes.sql',
      contains: ['CREATE TABLE baldes', 'cliente text PRIMARY KEY', 'fichas double precision', 'atualizado_em timestamptz'],
    },
  },
  {
    title: 'Ler e gravar o balde',
    do: 'Clique em Abrir src/db/baldes.ts e digite garantirBalde, lerBalde e salvarBalde.',
    learn:
      'garantirBalde cria o balde cheio para um cliente novo; com [ON CONFLICT DO NOTHING](on-conflict), um cliente que já tem balde fica como está. Depois dele, lerBalde sempre acha a linha, e salvarBalde grava as fichas que sobraram e o momento da conta. O SQL fica em src/db/, e a chave entra por [$1 em params](db-query).',
    ...digite(1, 'src/db/baldes.ts'),
    docs: ['on-conflict', 'db-query'],
    check: {
      kind: 'file',
      path: 'src/db/baldes.ts',
      contains: [
        'export async function garantirBalde',
        'ON CONFLICT (cliente) DO NOTHING',
        'export async function lerBalde',
        'export async function salvarBalde',
      ],
    },
  },
  {
    title: 'Gastar uma ficha',
    do: 'Clique em Abrir src/limite.ts e digite gastarFicha(db, cliente), que reabastece o balde e gasta uma ficha.',
    learn:
      'Ninguém põe fichas no balde de tempos em tempos: a cada requisição, a conta vê quanto tempo passou desde a última e devolve as fichas desse tempo, sem passar de 5. [Date](date-now) mede em milissegundos, por isso o / 1000. Com uma ficha ou mais, gasta uma, grava e devolve 0; com menos, devolve quantos segundos faltam para completar uma ficha, arredondados para cima.',
    file: 'src/limite.ts',
    example: { file: 'src/limite.ts', code: limite(1, false), exact: true, note: DIGITE },
    docs: ['token-bucket', 'date-now'],
    check: {
      kind: 'file',
      path: 'src/limite.ts',
      contains: ['export async function gastarFicha', 'Math.min(CAPACIDADE', 'segundos / SEGUNDOS_POR_FICHA', 'Math.ceil('],
    },
  },
  {
    title: 'Responder 429 com Retry-After',
    do: 'Em src/limite.ts, acrescente limitar(db, req), que lê a chave do cliente e devolve a resposta 429 quando o balde está vazio.',
    learn:
      'limitar lê a chave com [req.headers.get](headers): sem ela, não há balde para contar, e a resposta é 401. Com o balde vazio, monta o [429](status-429) com problema e acrescenta o [Retry-After](retry-after) com [headers.set](headers). Ela devolve a resposta em vez de lançar um erro, porque o deErro não sabe pôr cabeçalhos.',
    ...digite(1, 'src/limite.ts'),
    docs: ['status-429', 'retry-after', 'headers'],
    check: {
      kind: 'file',
      path: 'src/limite.ts',
      contains: ['export async function limitar', "req.headers.get('X-Api-Key')", 'problema(429', "headers.set('Retry-After'"],
    },
  },
  {
    title: 'A rota GET /frase',
    do: 'Clique em Abrir src/routes/frase.ts e digite a rota GET /frase.',
    learn:
      'A rota chama limitar na primeira linha: se voltar uma resposta, devolve o 429 e para ali. Passou, responde a frase. Toda rota que você quiser proteger começa com essas mesmas duas linhas.',
    ...comFetch(digite(1, 'src/routes/frase.ts'), {
      docs: ['response-pronta'],
      check: {
        kind: 'file',
        path: 'src/routes/frase.ts',
        contains: ['export async function frase', 'await limitar(env.db, req)', 'if (bloqueio) return bloqueio'],
      },
    }),
    docs: ['response-pronta', 'hono-rotas'],
    check: { kind: 'file', path: 'src/routes/frase.ts', contains: ["frase.get('/'", 'await limitar(c.env.db, c.req.raw)', 'if (bloqueio) return bloqueio'] },
  },
  {
    title: 'Ligue a rota e gaste as fichas',
    do: 'Em src/index.ts, troque o conteúdo pelo código abaixo e clique em Testar agora: o teste gasta as 5 fichas, e a sexta requisição responde 429.',
    learn:
      '[app.route](hono-route) liga /frase ao roteador, e [app.onError](hono-erros) responde o 401 da chave ausente. Depois, na aba Requisição, mande GET /frase com o cabeçalho X-Api-Key: ana seis vezes seguidas e veja o 429 e o Retry-After nos cabeçalhos. Espere 12 segundos e mande de novo: passa, porque voltou uma ficha.',
    ...comFetch(digite(1, 'src/index.ts'), {
      learn:
        'O index separa o caminho, chama a função do recurso e envolve tudo num [try/catch](erro-lancado): o deErro responde o 401 da chave ausente. Depois, na aba Requisição, mande GET /frase com o cabeçalho X-Api-Key: ana seis vezes seguidas e veja o 429 e o Retry-After nos cabeçalhos. Espere 12 segundos e mande de novo: passa, porque voltou uma ficha.',
      docs: ['fetch-rotear', 'erro-lancado'],
    }),
    docs: ['hono-route', 'hono-erros'],
    check: { kind: 'request', path: '/frase', send: { headers: chave('ana') }, status: 429, body: LIMITE_429.body, before: gastaCinco('ana') },
  },
]

// --- Stage 2: a burst at the same time ---

const PASSOS_RAJADA: GuidedStep[] = [
  {
    title: 'Oito requisições ao mesmo tempo',
    do: 'Leia o exemplo: é o que acontece hoje quando o cliente manda uma rajada. Nada para digitar ainda.',
    learn:
      'Seu gastarFicha lê o balde, faz a conta e grava depois. Se oito requisições chegam juntas, todas leem o balde antes de alguém gravar: todas veem 5 fichas e todas passam. É uma [condição de corrida](corrida-saldo), e o limite de 5 vira enfeite justo quando mais importa.',
    example: {
      code: String.raw`// requisição 1: lê 5 fichas ......... grava 4  -> 200
// requisição 2: lê 5 fichas ......... grava 4  -> 200
// ...
// requisição 8: lê 5 fichas ......... grava 4  -> 200   (deviam ser 3 respostas 429)`,
      note: 'A correção: ler, contar e gravar numa transação só, travando a linha do balde enquanto conta.',
    },
    docs: ['corrida-saldo'],
  },
  {
    title: 'Travar o balde: FOR UPDATE',
    do: 'Em src/db/baldes.ts, acrescente FOR UPDATE no fim do SELECT de lerBalde.',
    learn:
      '[SELECT … FOR UPDATE](select-for-update) trava a linha lida até o fim da transação: outra requisição do mesmo cliente que tente ler o balde espera a primeira gravar. Clientes diferentes não se atrapalham, porque cada um trava só a própria linha. Fora de uma transação, a trava solta na hora; o próximo passo cuida disso.',
    ...digite(2, 'src/db/baldes.ts'),
    docs: ['select-for-update'],
    check: { kind: 'file', path: 'src/db/baldes.ts', contains: ['SELECT fichas, atualizado_em FROM baldes WHERE cliente = $1 FOR UPDATE'] },
  },
  {
    title: 'Contar numa transação',
    do: 'Em src/limite.ts, troque gastarFicha pelo código abaixo: o mesmo corpo, dentro de db.transaction, usando tx no lugar de db.',
    learn:
      '[db.transaction](db-transaction) abre uma transação e entrega o tx: tudo o que usa o tx acontece junto. Com a linha travada do lerBalde até o salvarBalde, a segunda requisição só lê o balde depois que a primeira gravou. O resto da conta não muda.',
    ...digite(2, 'src/limite.ts'),
    docs: ['db-transaction', 'select-for-update'],
    check: { kind: 'file', path: 'src/limite.ts', contains: ['return db.transaction(async (tx) =>', 'garantirBalde(tx', 'lerBalde(tx', 'salvarBalde(tx'] },
  },
  {
    title: 'O limite segura a rajada',
    do: 'Clique em Testar agora: o teste gasta as 5 fichas e confere que a sexta ainda responde 429. Depois, clique em Rodar testes: a rajada de 8 deixa 3 de fora.',
    learn:
      'Na aba Requisição, as requisições saem uma de cada vez, então a rajada só aparece nos testes: oito requisições ao mesmo tempo, e o balde termina vazio. Na aba Banco, a tabela baldes mostra quantas fichas sobraram para cada chave que você usou.',
    docs: ['corrida-saldo', 'select-for-update'],
    check: { kind: 'request', path: '/frase', send: { headers: chave('ana') }, status: 429, body: LIMITE_429.body, before: gastaCinco('ana') },
  },
]

const testesBalde: Stage['tests'] = [
  {
    name: 'cinco requisições passam, e a sexta leva 429 com Retry-After',
    sequential: true,
    requests: [...cinco('ana'), { request: frase('ana'), expect: LIMITE_429 }],
    db: { sql: "SELECT fichas < 1 AS vazio FROM baldes WHERE cliente = 'ana'", rows: [{ vazio: true }] },
  },
  {
    name: 'cada cliente tem o seu balde',
    sequential: true,
    requests: [...cinco('ana'), passa('bia'), { request: frase('ana'), expect: { status: 429 } }],
  },
  {
    name: 'o balde enche com o tempo, sem passar de 5 fichas',
    sequential: true,
    requests: [passa('esperou'), { request: frase('meia-ficha'), expect: { ...LIMITE_429, headers: { 'Retry-After': ['6', '5'] } } }],
    db: { sql: "SELECT fichas FROM baldes WHERE cliente = 'esperou'", rows: [{ fichas: 4 }] },
  },
  {
    name: 'sem X-Api-Key responde 401, e rota inexistente 404',
    sequential: true,
    requests: [
      { request: { path: '/frase' }, expect: { status: 401, body: { status: 401, title: 'Chave ausente' } } },
      { request: { path: '/inexistente', headers: chave('ana') }, expect: { status: 404, body: { status: 404 } } },
    ],
  },
]

const checklistBalde: Stage['checklist'] = [
  { id: 'sql-parametrizado' },
  { id: 'camadas' },
  { id: 'sem-select-estrela' },
  { id: 'problem-json', before: cinco('ana'), request: frase('ana') },
]

const balde: Stage = {
  id: 'balde',
  title: 'Token bucket no banco',
  statement: 'Crie GET /frase com um balde de 5 fichas por chave de API, guardado no banco: sem ficha, 429 com Retry-After.',
  steps: PASSOS_BALDE,
  files: ['src/index.ts', 'src/env.ts', 'src/http.ts', 'src/limite.ts', 'src/db/baldes.ts', 'src/routes/frase.ts', 'migrations/001_baldes.sql'],
  seed: SEED,
  tests: testesBalde,
  checklist: checklistBalde,
  hints: [
    'A migração cria baldes (cliente text PRIMARY KEY, fichas double precision, atualizado_em timestamptz). Em src/db/baldes.ts, garantirBalde usa INSERT … ON CONFLICT (cliente) DO NOTHING, e lerBalde faz SELECT fichas, atualizado_em FROM baldes WHERE cliente = $1.',
    'Reabasteça antes de conferir: segundos = (agora - atualizado_em) / 1000, e fichas = Math.min(CAPACIDADE, balde.fichas + segundos / SEGUNDOS_POR_FICHA). Sem o Math.min, um cliente parado por uma hora juntaria 300 fichas.',
    'Com menos de uma ficha, a espera é Math.ceil((1 - fichas) * SEGUNDOS_POR_FICHA). A resposta é problema(429, "Muitas requisições"), e o cabeçalho vem de resposta.headers.set("Retry-After", String(espera)). Sem X-Api-Key, lance ErroHttp(401, "Chave ausente").',
  ],
  explanation:
    'O token bucket deixa passar rajadas curtas, até o tamanho do balde, e segura a média no ritmo em que as fichas voltam: aqui, 5 por minuto. ' +
    'Guardar o balde no banco, com o momento da última conta, faz o limite valer para todos os servidores da API, e o reabastecimento sai de uma conta, sem tarefa rodando em segundo plano. ' +
    'Em produção, a chave de API é conferida numa tabela de clientes: aqui, qualquer chave ganha um balde, e quem inventa chaves novas escapa do limite.',
  reference: { hono: referencia('hono', 1), fetch: referencia('fetch', 1) },
}

const rajada: Stage = {
  id: 'rajada',
  title: 'Rajada ao mesmo tempo',
  statement: 'Faça o limite valer numa rajada: 8 requisições simultâneas da mesma chave deixam passar só 5.',
  steps: PASSOS_RAJADA,
  files: balde.files,
  seed: SEED,
  tests: [
    ...testesBalde,
    {
      name: 'uma rajada de 8 requisições ao mesmo tempo só gasta as 5 fichas',
      requests: Array.from({ length: 8 }, () => ({ request: frase('rajada') })),
      // Not below 0: eight requests that all read 5 tokens and each subtract one in SQL end at -3, and all eight passed.
      db: { sql: "SELECT fichas >= 0 AND fichas < 1 AS vazio FROM baldes WHERE cliente = 'rajada'", rows: [{ vazio: true }] },
    },
  ],
  checklist: checklistBalde,
  hints: [
    'Hoje gastarFicha lê o balde e grava depois: na rajada, todas as requisições leem 5 fichas antes de alguém gravar. A leitura, a conta e a gravação precisam acontecer numa transação.',
    'Envolva o corpo de gastarFicha em return db.transaction(async (tx) => { … }) e passe tx, não db, para garantirBalde, lerBalde e salvarBalde.',
    'Em lerBalde, termine o SELECT com FOR UPDATE: a linha fica travada até a transação terminar, e a próxima requisição do mesmo cliente espera.',
  ],
  explanation:
    'Ler, decidir e gravar em passos separados deixa uma janela em que várias requisições leem o mesmo valor: é o mesmo erro do saldo que fica negativo. ' +
    'A transação com SELECT … FOR UPDATE fecha a janela: a linha do balde fica travada da leitura até a gravação, e as requisições do mesmo cliente passam uma de cada vez. ' +
    'Clientes diferentes travam linhas diferentes, então um cliente apressado não atrasa os outros.',
  reference: { hono: referencia('hono', 2), fetch: referencia('fetch', 2) },
}

export const cursoLimite: ProjectCourse = {
  baseFiles: { 'src/http.ts': HTTP },
  id: 'rate-limit',
  title: 'Rate limit',
  summary: 'Depois do básico: um token bucket por chave de API guardado no banco; acima do limite, 429 com Retry-After, mesmo numa rajada.',
  stages: [balde, rajada],
}
