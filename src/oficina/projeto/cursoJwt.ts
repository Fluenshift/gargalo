// Projeto "Auth com JWT" of the Oficina (issue #185): login with a short-lived JWT, a protected route, and refresh tokens with rotation.
// Every step that writes code shows the whole file to type, taken from the reference, so typing the steps in order ends at the reference.

import type { RequestSpec, TestStep } from '../exercise'
import { HTTP } from './cursoBancoRef'
import { ANA, referencia, SENHA } from './cursoJwtRef'
import type { Framework } from './project'
import type { GuidedStep, ProjectCourse, Stage } from './stage'

const post = (path: string, body: unknown): RequestSpec => ({ method: 'POST', path, body })
const bearer = (token: string) => ({ Authorization: 'Bearer ' + token })
const eu = (token: string): RequestSpec => ({ path: '/eu', headers: bearer(token) })

// The project runtime has no test clock, and waiting a minute per test would be slow; so the expired token is a real one,
// signed with the course's SEGREDO, whose exp passed in November 2023 (sub "1", exp 1700000000). Only an exp check rejects it.
export const TOKEN_VENCIDO = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIiwiZXhwIjoxNzAwMDAwMDAwfQ.krjhAa9h3Z7I21MNkS7jZIgZbzREudsuglzmpt9e2bM'
// Valid until 2100, but signed with another secret: only a signature check rejects it.
export const TOKEN_FALSO = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIiwiZXhwIjo0MTAyNDQ0ODAwfQ.YMISq01M9TU4gekvo7lOUV7WgxuDr0SciZcCn0_l8uI'
// Stage 3's seed: a refresh token of Ana's that expired yesterday.
const REFRESH_VENCIDO = 'refresh-vencido-da-ana'

const LOGIN_OK = { status: 200, body: { token_type: 'Bearer', expires_in: 60 }, absent: ['senha', 'senha_hash'] }
/** Logs Ana in, keeping her access token as {{token}}. */
const login: TestStep = { request: post('/login', ANA), expect: LOGIN_OK, save: { token: 'body.access_token' } }
/** From stage 3, also her refresh token as {{refresh}}. */
const loginPar: TestStep = { ...login, save: { token: 'body.access_token', refresh: 'body.refresh_token' } }
const ANA_EU = { id: 1, email: ANA.email }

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

// --- Stage 1: login ---

const PASSOS_LOGIN: GuidedStep[] = [
  {
    title: 'O que é um JWT',
    do: 'Leia o exemplo: é o token que o seu login vai devolver. Nada para digitar ainda.',
    learn:
      'Depois do login, o cliente prova quem é a cada requisição mandando um token, sem repetir a senha. Um [JWT](jwt) tem três partes em base64url separadas por ponto: cabeçalho, dados e assinatura. Os dados dizem quem é (sub) e até quando vale (exp, em segundos), e a assinatura, feita com um segredo só do servidor, impede que alguém os altere. Qualquer um lê os dados, então nunca ponha senha neles.',
    example: {
      code: String.raw`// Um JWT de verdade (as três partes, separadas por ponto):
// eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIiwiZXhwIjoxNzAwMDAwMDAwfQ.krjhAa9h3Z7I…
//
// cabeçalho:  { "alg": "HS256", "typ": "JWT" }   -> como foi assinado
// dados:      { "sub": "1", "exp": 1700000000 }  -> usuário 1, vale até 14/11/2023
// assinatura: HMAC-SHA256 de "cabeçalho.dados" com o segredo -> só o servidor sabe refazer`,
      note: 'Neste curso: POST /login devolve um JWT que vale 60 segundos, GET /eu só responde a quem o envia, e POST /refresh troca o par antes de vencer.',
    },
    docs: ['jwt'],
  },
  {
    title: 'O que já vem pronto',
    do: 'Clique em Abrir src/senha.ts e leia; depois abra src/http.ts. Você vai usar as funções dos dois, não editá-las.',
    learn:
      'O curso começa com dois arquivos prontos, para você focar nos tokens. [confereSenha](senha-helper) refaz o hash da senha digitada e diz se bate com o guardado no banco. [ErroHttp e problema](http-helpers) montam erros em problem+json, e deErro transforma qualquer erro lançado numa resposta.',
    file: 'src/senha.ts',
    example: {
      file: 'modelo',
      code: String.raw`import { ErroHttp } from '../http'
import { confereSenha } from '../senha'

// Senha errada: lance um ErroHttp com o status, e o deErro responde em problem+json.
if (!(await confereSenha(senha, usuario.senha_hash))) throw new ErroHttp(401, 'Credenciais inválidas')`,
      note: 'Você só vai importar essas funções; não precisa editar os arquivos.',
    },
    docs: ['senha-helper', 'http-helpers', 'problem-json'],
  },
  {
    title: 'A tabela usuarios, com a Ana dentro',
    do: 'Clique em Abrir migrations/001_usuarios.sql, digite o código abaixo e clique em Aplicar migrações.',
    learn:
      'A [migração](sql-migracao) cria a tabela usuarios e já grava uma usuária para você testar: ana@exemplo.com, com a senha senha-da-ana. A coluna senha_hash guarda só "sal:hash", nunca a senha. Copie o hash exatamente como está: é o da senha senha-da-ana.',
    ...digite(1, 'migrations/001_usuarios.sql', 'O hash é longo: copie e cole. Os comentários (-- …) são opcionais.'),
    docs: ['sql-migracao'],
    check: {
      kind: 'file',
      path: 'migrations/001_usuarios.sql',
      contains: ['CREATE TABLE usuarios', 'email text NOT NULL UNIQUE', 'senha_hash', 'ana@exemplo.com'],
    },
  },
  {
    title: 'Buscar quem está entrando',
    do: 'Clique em Abrir src/db/usuarios.ts e digite buscarCredenciais(db, email).',
    learn:
      'O login precisa do id e do senha_hash de quem tem aquele e-mail; o SQL fica em src/db/, e a rota só chama a função. O e-mail entra por [$1 em params](db-query), nunca colado no SQL. Só o login lê o senha_hash: nenhuma resposta da API o devolve.',
    ...digite(1, 'src/db/usuarios.ts'),
    docs: ['db-query'],
    check: {
      kind: 'file',
      path: 'src/db/usuarios.ts',
      contains: ['export async function buscarCredenciais', 'SELECT id, senha_hash FROM usuarios WHERE email = $1'],
    },
  },
  {
    title: 'Assinar o access token',
    do: 'Clique em Abrir src/auth.ts e digite criarAccessToken(usuarioId), que assina o JWT, e emitirTokens(usuarioId), que monta a resposta do login.',
    learn:
      "O [helper JWT do Hono](hono-jwt) assina para você: sign(dados, segredo, 'HS256') devolve o token pronto. Os dados são sub, o id do usuário em texto, e exp, o momento em que o token vence, em segundos. O access token vive pouco de propósito, para que um token vazado pare logo de funcionar: aqui 60 segundos, para você ver vencer, e em produção uns 15 minutos.",
    ...comFetch(digite(1, 'src/auth.ts'), {
      learn:
        'Sem biblioteca, você monta o JWT com o crypto do navegador. Cabeçalho e dados viram JSON em [base64url](base64url), e [crypto.subtle.sign](subtle-hmac) calcula o HMAC-SHA256 de "cabeçalho.dados" com o segredo. Os dados são sub, o id em texto, e exp, quando vence, em segundos; o access token vive pouco de propósito: aqui 60 segundos, para você ver vencer, e em produção uns 15 minutos.',
      docs: ['subtle-hmac', 'base64url', 'jwt'],
      check: {
        kind: 'file',
        path: 'src/auth.ts',
        contains: ['export async function criarAccessToken', "crypto.subtle.sign('HMAC'", 'export async function emitirTokens'],
      },
    }),
    docs: ['hono-jwt', 'jwt'],
    check: {
      kind: 'file',
      path: 'src/auth.ts',
      contains: ["from 'hono/jwt'", 'export async function criarAccessToken', "'HS256'", 'export async function emitirTokens'],
    },
  },
  {
    title: 'A rota POST /login',
    do: 'Clique em Abrir src/routes/login.ts e digite a rota POST /login.',
    learn:
      'A rota lê email e senha, busca o usuário e confere a senha com confereSenha. E-mail desconhecido e senha errada respondem o mesmo [401](auth-401-403) "Credenciais inválidas": assim ninguém descobre quais e-mails existem. Deu certo, responde 200 com o que emitirTokens montou.',
    ...comFetch(digite(1, 'src/routes/login.ts'), {
      docs: ['fetch-body', 'auth-401-403', 'erro-lancado'],
      check: { kind: 'file', path: 'src/routes/login.ts', contains: ['export async function login', 'confereSenha(', 'ErroHttp(401', 'emitirTokens('] },
    }),
    docs: ['hono-body', 'auth-401-403', 'erro-lancado'],
    check: { kind: 'file', path: 'src/routes/login.ts', contains: ["login.post('/'", 'confereSenha(', 'ErroHttp(401', 'emitirTokens('] },
  },
  {
    title: 'Ligue a rota e faça login',
    do: 'Em src/index.ts, troque o conteúdo pelo código abaixo e clique em Testar agora: o login da Ana responde 200 com o access_token.',
    learn:
      '[app.route](hono-route) liga /login ao roteador, e [app.onError](hono-erros) passa todo erro lançado pelo deErro: sem ele, o ErroHttp 401 viraria um 500 genérico. Depois, na aba Requisição, mande POST /login com {"email": "ana@exemplo.com", "senha": "senha-da-ana"} e veja o token. Troque a senha e veja o 401.',
    ...comFetch(digite(1, 'src/index.ts'), {
      learn:
        'O index separa o caminho, chama a função do recurso e envolve tudo num [try/catch](erro-lancado): o deErro transforma o ErroHttp 401 em resposta. Depois, na aba Requisição, mande POST /login com {"email": "ana@exemplo.com", "senha": "senha-da-ana"} e veja o token. Troque a senha e veja o 401.',
      docs: ['fetch-rotear', 'erro-lancado'],
    }),
    docs: ['hono-route', 'hono-erros'],
    check: { kind: 'request', method: 'POST', path: '/login', send: { body: ANA }, status: 200, body: LOGIN_OK.body, absent: LOGIN_OK.absent },
  },
]

// --- Stage 2: the protected route and its 401s ---

const PASSOS_PROTEGIDA: GuidedStep[] = [
  {
    title: 'Três jeitos de levar 401',
    do: 'Leia o exemplo: são as respostas que GET /eu vai dar. Nada para digitar ainda.',
    learn:
      'O cliente manda o token no cabeçalho Authorization: Bearer a cada requisição. A rota confere antes de tudo e responde [401](auth-401-403), "não sei quem é você", em três casos: sem token, com a assinatura que não confere e com o exp no passado. O título do erro diz qual foi, para o cliente saber se basta renovar o token.',
    example: {
      code: String.raw`// GET /eu  sem Authorization                          -> 401 Não autenticado
// GET /eu  Authorization: Bearer <token adulterado>   -> 401 Token inválido
// GET /eu  Authorization: Bearer <token vencido>      -> 401 Token expirado
// GET /eu  Authorization: Bearer <token do login>     -> 200 { "id": 1, "email": "ana@exemplo.com" }`,
      note: '403 é outra coisa: "sei quem é, mas não pode". Este curso não tem papéis, então só aparece o 401.',
    },
    docs: ['auth-401-403', 'jwt'],
  },
  {
    title: 'Buscar o usuário pelo id',
    do: 'Em src/db/usuarios.ts, acrescente buscarUsuario(db, id), que devolve só id e email.',
    learn:
      'GET /eu mostra quem é o dono do token: o id vem do sub, e o resto vem do banco. Liste as colunas que saem, id e email, para o senha_hash nunca vazar numa resposta.',
    ...digite(2, 'src/db/usuarios.ts'),
    docs: ['db-colunas'],
    check: { kind: 'file', path: 'src/db/usuarios.ts', contains: ['export async function buscarUsuario', 'SELECT id, email FROM usuarios WHERE id = $1'] },
  },
  {
    title: 'Conferir o token: exigirLogin',
    do: 'Em src/auth.ts, acrescente exigirLogin(req), que confere o token e devolve o id do usuário, ou lança 401.',
    learn:
      '[verify](hono-jwt) refaz a assinatura e confere o exp: devolve os dados, ou lança um erro. Quando o token venceu, o erro tem o name JwtTokenExpired: responda 401 "Token expirado" nesse caso e 401 "Token inválido" nos outros. O terceiro argumento, \'HS256\', fixa o algoritmo, e um token que diga outro no cabeçalho é recusado.',
    ...comFetch(digite(2, 'src/auth.ts'), {
      learn:
        'Para conferir, refaça a conta: [crypto.subtle.verify](subtle-hmac) diz se a assinatura bate com "cabeçalho.dados". Se bater, leia os dados e compare exp com o relógio: Date.now() está em milissegundos, exp em segundos. Qualquer falha no caminho (base64 quebrado, JSON inválido) vira 401 "Token inválido", e exp no passado vira 401 "Token expirado".',
      docs: ['subtle-hmac', 'base64url', 'auth-401-403'],
      check: {
        kind: 'file',
        path: 'src/auth.ts',
        contains: ['export async function exigirLogin', "crypto.subtle.verify('HMAC'", 'Token expirado', 'Date.now() / 1000'],
      },
    }),
    docs: ['hono-jwt', 'hono-jwt-middleware', 'auth-401-403'],
    check: { kind: 'file', path: 'src/auth.ts', contains: ['export async function exigirLogin', 'verify(token', 'JwtTokenExpired', 'Token expirado'] },
  },
  {
    title: 'A rota GET /eu',
    do: 'Clique em Abrir src/routes/eu.ts e digite a rota GET /eu.',
    learn:
      'A rota chama exigirLogin na primeira linha: se ele lançar, o handler para ali e o deErro responde o 401. Com o id em mãos, busca o usuário e devolve id e email. Toda rota que precisar de login começa com essa mesma linha.',
    ...comFetch(digite(2, 'src/routes/eu.ts'), {
      docs: ['fetch-header', 'erro-lancado'],
      check: { kind: 'file', path: 'src/routes/eu.ts', contains: ['export async function eu', 'await exigirLogin(req)', 'buscarUsuario('] },
    }),
    docs: ['hono-header', 'erro-lancado'],
    check: { kind: 'file', path: 'src/routes/eu.ts', contains: ["eu.get('/'", 'await exigirLogin(c.req.raw)', 'buscarUsuario('] },
  },
  {
    title: 'Ligue /eu e veja o primeiro 401',
    do: 'Em src/index.ts, troque o conteúdo pelo código abaixo e clique em Testar agora: GET /eu sem token responde 401 "Não autenticado".',
    learn: 'O index ganha a rota /eu, ao lado de /login. Sem o cabeçalho Authorization, exigirLogin lança o primeiro dos três 401.',
    ...comFetch(digite(2, 'src/index.ts'), { docs: ['fetch-rotear'] }),
    docs: ['hono-route'],
    check: { kind: 'request', path: '/eu', status: 401, body: { status: 401, title: 'Não autenticado' } },
  },
  {
    title: 'Com o token, 200',
    do: 'Clique em Testar agora: o teste faz login como a Ana e manda GET /eu com o access_token dela. Depois, faça o mesmo à mão e espere um minuto.',
    learn:
      'Na aba Requisição, faça login, copie o access_token e mande GET /eu com o cabeçalho Authorization: Bearer seguido do token: responde 200 com a Ana. Espere um minuto e mande de novo. O mesmo token agora responde 401 "Token expirado": o exp passou.',
    docs: ['auth-401-403'],
    check: { kind: 'request', path: '/eu', send: { headers: bearer('{{token}}') }, status: 200, body: ANA_EU, absent: ['senha_hash'], before: [login] },
  },
  {
    title: 'O token vencido',
    do: 'Clique em Testar agora: GET /eu leva um token assinado com o seu segredo, mas que venceu em 2023, e deve responder 401 "Token expirado".',
    learn:
      'Esperar um minuto em cada teste deixaria tudo lento, então os testes usam um token pronto: assinado com o mesmo SEGREDO do seu src/auth.ts, com o exp de novembro de 2023. A assinatura confere; só a conferência do exp o barra. Sem ela, um token vazado valeria para sempre.',
    docs: ['jwt'],
    check: { kind: 'request', path: '/eu', send: { headers: bearer(TOKEN_VENCIDO) }, status: 401, body: { status: 401, title: 'Token expirado' } },
  },
]

// --- Stage 3: refresh tokens with rotation ---

const PASSOS_REFRESH: GuidedStep[] = [
  {
    title: 'Por que dois tokens',
    do: 'Leia o exemplo: é a conversa entre o cliente e a API que você vai construir. Nada para digitar ainda.',
    learn:
      'O access token vence rápido, e pedir a senha a cada minuto seria insuportável. O [refresh token](refresh-token) vive dias, fica guardado no banco e só serve para pedir um par novo em POST /refresh. Na rotação, cada refresh token vale uma vez só: o servidor o apaga ao usar e devolve outro, e quem roubou o antigo fica com um token morto.',
    example: {
      code: String.raw`// POST /login    { email, senha }          -> 200 { access_token: A1, refresh_token: R1 }
// GET  /eu       Bearer A1                 -> 200 ... um minuto depois: 401 Token expirado
// POST /refresh  { refresh_token: R1 }     -> 200 { access_token: A2, refresh_token: R2 }
// POST /refresh  { refresh_token: R1 }     -> 401 Refresh token inválido (R1 já foi usado)`,
    },
    docs: ['refresh-token'],
  },
  {
    title: 'A tabela refresh_tokens',
    do: 'Clique em Abrir migrations/002_refresh_tokens.sql, digite o código abaixo e clique em Aplicar migrações.',
    learn:
      'Cada linha é um refresh token vivo: o valor, de quem é e até quando vale. [REFERENCES](migracao-sql) liga o usuario_id à tabela usuarios. O access token não vai para o banco: a assinatura basta para conferi-lo.',
    ...digite(3, 'migrations/002_refresh_tokens.sql', 'Os comentários (-- …) explicam o código: digitá-los é opcional.'),
    docs: ['migracao-sql'],
    check: {
      kind: 'file',
      path: 'migrations/002_refresh_tokens.sql',
      contains: ['CREATE TABLE refresh_tokens', 'REFERENCES usuarios', 'expira_em timestamptz'],
    },
  },
  {
    title: 'Guardar e gastar o refresh token',
    do: 'Clique em Abrir src/db/refresh.ts e digite guardarRefresh(db, usuarioId) e consumirRefresh(db, token).',
    learn:
      'O refresh token não precisa de assinatura: é um valor aleatório, de [crypto.randomUUID()](random-uuid), que só o banco conhece. Gastar é apagar: [DELETE … RETURNING](delete-returning) remove a linha e devolve o usuario_id numa consulta só. Token já usado, vencido ou inventado não acha linha, e a função devolve undefined.',
    ...digite(3, 'src/db/refresh.ts'),
    docs: ['random-uuid', 'delete-returning', 'db-query'],
    check: {
      kind: 'file',
      path: 'src/db/refresh.ts',
      contains: [
        'export async function guardarRefresh',
        'crypto.randomUUID()',
        'export async function consumirRefresh',
        'DELETE FROM refresh_tokens WHERE token = $1 AND expira_em > now() RETURNING usuario_id',
      ],
    },
  },
  {
    title: 'O par de tokens',
    do: 'Em src/auth.ts, troque emitirTokens pelo código abaixo: agora ela recebe o banco e devolve também o refresh_token.',
    learn:
      'emitirTokens passa a gravar um refresh token novo a cada chamada, por isso recebe o banco como primeiro argumento. A resposta segue os nomes do OAuth 2.0: access_token, token_type, expires_in e refresh_token. O login vai quebrar até o próximo passo, que passa o banco a ela.',
    ...digite(3, 'src/auth.ts'),
    docs: ['refresh-token'],
    check: {
      kind: 'file',
      path: 'src/auth.ts',
      contains: ["import { guardarRefresh } from './db/refresh'", 'refresh_token: await guardarRefresh(db, usuarioId)'],
    },
  },
  {
    title: 'O login devolve o par',
    do: 'Em src/routes/login.ts, passe o banco para emitirTokens e clique em Testar agora: o login responde 200 de novo, agora com o refresh_token.',
    learn:
      'Só a última linha da rota muda: emitirTokens recebe o banco antes do id. Na aba Requisição, faça login e veja os dois tokens na resposta; o refresh_token também aparece na tabela refresh_tokens, na aba Banco.',
    ...comFetch(digite(3, 'src/routes/login.ts'), { docs: ['env'] }),
    docs: ['env'],
    check: { kind: 'request', method: 'POST', path: '/login', send: { body: ANA }, status: 200, body: LOGIN_OK.body, absent: LOGIN_OK.absent },
  },
  {
    title: 'A rota POST /refresh',
    do: 'Clique em Abrir src/routes/refresh.ts e digite a rota POST /refresh.',
    learn:
      'A rota lê o refresh_token do corpo e o gasta com consumirRefresh. Não achou linha: 401 "Refresh token inválido", e o cliente manda o usuário fazer login de novo. Achou: responde um par novo, com outro refresh token.',
    ...comFetch(digite(3, 'src/routes/refresh.ts'), {
      check: {
        kind: 'file',
        path: 'src/routes/refresh.ts',
        contains: ['export async function refresh', 'consumirRefresh(', "ErroHttp(401, 'Refresh token inválido'", 'emitirTokens('],
      },
    }),
    docs: ['refresh-token', 'auth-401-403'],
    check: {
      kind: 'file',
      path: 'src/routes/refresh.ts',
      contains: ["refresh.post('/'", 'consumirRefresh(', "ErroHttp(401, 'Refresh token inválido'", 'emitirTokens('],
    },
  },
  {
    title: 'Ligue /refresh e troque o par',
    do: 'Em src/index.ts, troque o conteúdo pelo código abaixo e clique em Testar agora: o teste faz login e troca o refresh token por um par novo.',
    learn: 'O index ganha a rota /refresh. O teste faz login, guarda o refresh_token e o manda em POST /refresh: a resposta é um par novo.',
    ...comFetch(digite(3, 'src/index.ts'), { docs: ['fetch-rotear'] }),
    docs: ['hono-route'],
    check: {
      kind: 'request',
      method: 'POST',
      path: '/refresh',
      send: { body: { refresh_token: '{{refresh}}' } },
      status: 200,
      body: LOGIN_OK.body,
      before: [loginPar],
    },
  },
  {
    title: 'O refresh token velho morre',
    do: 'Clique em Testar agora: o teste usa o mesmo refresh token duas vezes, e a segunda deve responder 401.',
    learn:
      'Na aba Requisição, faça à mão: login, POST /refresh com o refresh_token, e de novo com o mesmo. A primeira troca dá 200 e um par novo; a segunda, 401 "Refresh token inválido", porque a linha já foi apagada. O access_token novo vale mais 60 segundos em GET /eu.',
    docs: ['refresh-token', 'delete-returning'],
    check: {
      kind: 'request',
      method: 'POST',
      path: '/refresh',
      send: { body: { refresh_token: '{{refresh}}' } },
      status: 401,
      body: { status: 401, title: 'Refresh token inválido' },
      before: [loginPar, { request: post('/refresh', { refresh_token: '{{refresh}}' }), expect: { status: 200 } }],
    },
  },
]

const loginStage: Stage = {
  id: 'login',
  title: 'Login com JWT',
  statement: 'Crie POST /login: confere e-mail e senha e devolve um JWT assinado que vence em 60 segundos.',
  steps: PASSOS_LOGIN,
  files: [
    'src/index.ts',
    'src/env.ts',
    'src/http.ts',
    'src/senha.ts',
    'src/auth.ts',
    'src/db/usuarios.ts',
    'src/routes/login.ts',
    'migrations/001_usuarios.sql',
  ],
  tests: [
    {
      name: 'login certo devolve um access token Bearer de 60 segundos',
      sequential: true,
      // save fails when access_token is missing; the db decodes the token's payload and checks that exp is 50 to 65 s away (a few seconds of slack for a database on another clock).
      requests: [login],
      db: {
        sql: "SELECT CASE WHEN $1 ~ '^[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]*$' THEN (convert_from(decode(rpad(p, (length(p) + 3) / 4 * 4, '='), 'base64'), 'UTF8')::json ->> 'exp')::numeric - extract(epoch FROM now()) BETWEEN 50 AND 65 END AS curto FROM (SELECT translate(split_part($1, '.', 2), '-_', '+/') AS p) t",
        params: ['{{token}}'],
        rows: [{ curto: true }],
      },
    },
    {
      name: 'senha errada e e-mail desconhecido respondem o mesmo 401',
      sequential: true,
      requests: [
        { request: post('/login', { ...ANA, senha: 'chute' }), expect: { status: 401, body: { status: 401, title: 'Credenciais inválidas' } } },
        { request: post('/login', { ...ANA, email: 'ninguem@exemplo.com' }), expect: { status: 401, body: { status: 401, title: 'Credenciais inválidas' } } },
      ],
    },
    {
      name: 'corpo sem email ou senha responde 400, e rota inexistente 404',
      sequential: true,
      requests: [
        { request: post('/login', {}), expect: { status: 400, body: { status: 400 } } },
        { request: post('/login', { email: ANA.email, senha: 123 }), expect: { status: 400, body: { status: 400 } } },
        { request: { path: '/inexistente' }, expect: { status: 404, body: { status: 404 } } },
      ],
    },
  ],
  checklist: [
    { id: 'sql-parametrizado' },
    { id: 'camadas' },
    { id: 'sem-select-estrela' },
    { id: 'problem-json', request: post('/login', { ...ANA, senha: 'chute' }) },
    { id: 'sem-vazar-campos', requests: [post('/login', ANA)], fields: ['senha', 'senha_hash'] },
  ],
  hints: [
    'A migração cria a tabela e grava a Ana: confira se 001_usuarios.sql tem o INSERT com o hash completo. Em src/db/usuarios.ts, buscarCredenciais faz SELECT id, senha_hash FROM usuarios WHERE email = $1.',
    "O token sai de criarAccessToken: no Hono, sign({ sub: String(usuarioId), exp }, SEGREDO, 'HS256') de 'hono/jwt'; no fetch puro, crypto.subtle.sign('HMAC', …) sobre \"cabeçalho.dados\" em base64url. exp é Math.floor(Date.now() / 1000) + 60.",
    'A resposta do login é { access_token, token_type: "Bearer", expires_in: 60 }. Senha errada ou e-mail desconhecido: throw new ErroHttp(401, "Credenciais inválidas"), e o app.onError(deErro) (ou o try/catch do index) transforma em problem+json.',
  ],
  explanation:
    'O JWT carrega quem é o usuário e até quando vale, assinado com HMAC: o servidor confere sem consultar o banco, e ninguém altera os dados sem o segredo. ' +
    'Por isso mesmo ele não pode ser revogado antes do exp, e o access token vive pouco: em produção, minutos. ' +
    'E-mail desconhecido e senha errada dão a mesma resposta para não entregar quais e-mails têm conta.',
  reference: { hono: referencia('hono', 1), fetch: referencia('fetch', 1) },
}

const protegida: Stage = {
  id: 'protegida',
  title: 'Rota protegida e o 401',
  statement: 'Crie GET /eu: responde quem é o dono do token, e 401 sem token, com token adulterado ou com token vencido.',
  steps: PASSOS_PROTEGIDA,
  files: [...loginStage.files, 'src/routes/eu.ts'],
  tests: [
    {
      name: 'com o token do login, GET /eu responde quem é',
      sequential: true,
      requests: [login, { request: eu('{{token}}'), expect: { status: 200, body: ANA_EU, absent: ['senha_hash'] } }],
    },
    {
      name: 'sem token responde 401',
      sequential: true,
      requests: [
        { request: { path: '/eu' }, expect: { status: 401, body: { status: 401, title: 'Não autenticado' } } },
        { request: { path: '/eu', headers: { Authorization: 'Basic YW5hOnNlbmhh' } }, expect: { status: 401, body: { status: 401 } } },
      ],
    },
    {
      name: 'token adulterado ou malformado responde 401',
      sequential: true,
      requests: [
        { request: eu(TOKEN_FALSO), expect: { status: 401, body: { status: 401, title: 'Token inválido' } } },
        { request: eu('isto-nao-e-um-jwt'), expect: { status: 401, body: { status: 401, title: 'Token inválido' } } },
      ],
    },
    {
      name: 'token vencido responde 401 Token expirado',
      requests: [{ request: eu(TOKEN_VENCIDO), expect: { status: 401, body: { status: 401, title: 'Token expirado' } } }],
    },
  ],
  checklist: [
    { id: 'sql-parametrizado' },
    { id: 'camadas' },
    { id: 'sem-select-estrela' },
    { id: 'problem-json', request: eu(TOKEN_VENCIDO) },
    { id: 'sem-vazar-campos', before: [login], requests: [post('/login', ANA), eu('{{token}}')], fields: ['senha', 'senha_hash'] },
  ],
  hints: [
    'Leia o cabeçalho com req.headers.get("Authorization") (no Hono, c.req.raw é a Request) e separe "Bearer <token>" no espaço. Sem o "Bearer" ou sem o token, lance ErroHttp(401, "Não autenticado").',
    "No Hono, verify(token, SEGREDO, 'HS256') de 'hono/jwt' lança quando algo falha; no fetch puro, crypto.subtle.verify('HMAC', chave, assinatura, \"cabeçalho.dados\") devolve false quando a assinatura não bate. Envolva num try/catch e lance ErroHttp(401, \"Token inválido\").",
    'O token vencido tem a assinatura certa: só o exp o barra. No Hono, o erro do verify tem name "JwtTokenExpired"; no fetch puro, compare sessao.exp com Date.now() / 1000. Nos dois, o título é exatamente "Token expirado".',
  ],
  explanation:
    'O 401 diz "não sei quem é você", e o título diz por quê: sem token, o cliente pede login; com o token vencido, basta renová-lo. ' +
    'Conferir o exp é o que faz o token curto valer alguma coisa: sem ele, um token vazado abriria a API para sempre. ' +
    'Os testes usam um token pronto, assinado com o seu segredo e vencido em 2023, porque o relógio não pode ser adiantado; no cliente HTTP, você viu o mesmo 401 acontecer esperando um minuto.',
  reference: { hono: referencia('hono', 2), fetch: referencia('fetch', 2) },
}

const refresh: Stage = {
  id: 'refresh',
  title: 'Refresh token com rotação',
  statement: 'Faça o login devolver também um refresh token e crie POST /refresh: troca o par, e o refresh token usado para de funcionar.',
  steps: PASSOS_REFRESH,
  files: [...protegida.files, 'src/db/refresh.ts', 'src/routes/refresh.ts', 'migrations/002_refresh_tokens.sql'],
  seed: `INSERT INTO refresh_tokens (token, usuario_id, expira_em) VALUES ('${REFRESH_VENCIDO}', 1, now() - interval '1 day')`,
  tests: [
    {
      name: 'login devolve o par e guarda o refresh token',
      requests: [{ request: post('/login', ANA), expect: LOGIN_OK }],
      db: { sql: 'SELECT count(*)::int AS n FROM refresh_tokens WHERE usuario_id = 1 AND expira_em > now()', rows: [{ n: 1 }] },
    },
    {
      name: 'refresh troca o par, e o access token novo abre GET /eu',
      sequential: true,
      requests: [
        loginPar,
        { request: post('/refresh', { refresh_token: '{{refresh}}' }), expect: LOGIN_OK, save: { token: 'body.access_token', refresh: 'body.refresh_token' } },
        { request: eu('{{token}}'), expect: { status: 200, body: ANA_EU } },
        { request: post('/refresh', { refresh_token: '{{refresh}}' }), expect: LOGIN_OK },
      ],
    },
    {
      name: 'refresh token usado não funciona de novo (rotação)',
      sequential: true,
      requests: [
        loginPar,
        { request: post('/refresh', { refresh_token: '{{refresh}}' }), expect: { status: 200 } },
        { request: post('/refresh', { refresh_token: '{{refresh}}' }), expect: { status: 401, body: { status: 401, title: 'Refresh token inválido' } } },
      ],
    },
    {
      name: 'refresh token vencido, inventado ou ausente é recusado',
      sequential: true,
      requests: [
        { request: post('/refresh', { refresh_token: REFRESH_VENCIDO }), expect: { status: 401, body: { status: 401, title: 'Refresh token inválido' } } },
        { request: post('/refresh', { refresh_token: 'inventado' }), expect: { status: 401, body: { status: 401 } } },
        { request: post('/refresh', {}), expect: { status: 400, body: { status: 400 } } },
      ],
    },
  ],
  checklist: [
    { id: 'sql-parametrizado' },
    { id: 'camadas' },
    { id: 'sem-select-estrela' },
    { id: 'problem-json', request: post('/refresh', { refresh_token: 'inventado' }) },
    { id: 'sem-vazar-campos', requests: [post('/login', ANA)], fields: ['senha', 'senha_hash'] },
  ],
  hints: [
    "A tabela é refresh_tokens (token text PRIMARY KEY, usuario_id int REFERENCES usuarios (id), expira_em timestamptz). Guarde com crypto.randomUUID() e now() + interval '7 days'.",
    'Gastar o refresh token é apagá-lo: DELETE FROM refresh_tokens WHERE token = $1 AND expira_em > now() RETURNING usuario_id. Sem linha de volta, o token já foi usado, venceu ou nunca existiu: ErroHttp(401, "Refresh token inválido").',
    'emitirTokens(db, usuarioId) devolve { access_token, token_type: "Bearer", expires_in: 60, refresh_token }, e o login e o refresh chamam a mesma função. Confira se o login passa o banco: emitirTokens(c.env.db, usuario.id) no Hono, emitirTokens(env.db, usuario.id) no fetch puro.',
  ],
  explanation:
    'O access token curto não pode ser revogado, mas vence logo; o refresh token vive dias, mas mora no banco, e apagar a linha o revoga na hora. ' +
    'A rotação faz cada refresh token valer uma vez: um DELETE … RETURNING decide numa consulta só, e duas requisições com o mesmo token não ganham dois pares. ' +
    'Em produção, guarde o hash do refresh token em vez do valor, como a senha, e, ao ver um refresh token já usado chegar de novo, revogue todos os do usuário: é sinal de roubo.',
  reference: { hono: referencia('hono', 3), fetch: referencia('fetch', 3) },
}

export const cursoJwt: ProjectCourse = {
  baseFiles: { 'src/http.ts': HTTP, 'src/senha.ts': SENHA },
  id: 'jwt',
  title: 'Auth com JWT',
  summary: 'Depois do E-commerce: login com JWT de vida curta, rota protegida com 401 e refresh token com rotação.',
  stages: [loginStage, protegida, refresh],
}
