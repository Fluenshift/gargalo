// Course "Fundamentos: Mural de recados" (#235, #243): the Oficina's first course, from the machine to the first errors.
// Steps at the example level (spec decision 2): a pattern with other names, never the answer; no exact example, no "Digite".

import { PRIMEIRO_APP, referencia } from './cursoFundamentosRef'
import type { GuidedStep, ProjectCourse, Stage } from './stage'

const ref = (entrega: number) => ({ hono: referencia('hono', entrega), fetch: referencia('fetch', entrega) })

// --- Entrega 0: a máquina ---

const PASSOS_MAQUINA: GuidedStep[] = [
  {
    title: 'Instale o Bun',
    do: 'Instale o Bun pela página oficial. Depois, num terminal novo, rode bun --version.',
    learn:
      'O [Bun](bun-instalar) roda o seu código TypeScript e os testes, e instala os pacotes do projeto. O [terminal](terminal) é onde você digita os comandos: no Windows, o PowerShell; no macOS e no Linux, o Terminal. Se bun --version mostrar um número de versão, deu certo.',
    example: { file: 'Terminal', code: '$ bun --version\n1.2.21', note: 'A sua versão pode ser outra: o kit pede 1.2 ou mais nova.' },
    docs: ['bun-instalar', 'terminal'],
  },
  {
    title: 'Baixe o kit e abra a pasta na IDE',
    do: 'Clique em Baixar kit, descompacte o .zip e abra a pasta inteira na sua IDE.',
    learn:
      'O kit é o projeto da sua API: src/ tem o código, tests/ tem os testes da entrega, e o package.json lista os comandos. Abra a [pasta inteira](ide-pasta), e não um arquivo só, para a IDE mostrar todos os arquivos. Qualquer IDE serve; o VS Code é gratuito.',
    docs: ['ide-pasta'],
  },
  {
    title: 'Instale as dependências',
    do: 'Abra um terminal na pasta do kit e rode bun install.',
    learn:
      '[bun install](bun-install) baixa os pacotes que o package.json pede para a pasta node_modules. Você roda uma vez por projeto, e de novo quando o package.json mudar. No VS Code, Terminal > Novo terminal já abre na pasta do projeto.',
    docs: ['bun-install', 'terminal'],
  },
  {
    title: 'Rode os testes e leia a falha',
    do: 'Rode bun run test. Um teste falha: leia o que ele esperava e o que veio.',
    learn:
      'Um [teste](bun-test) chama a API e compara a resposta com a esperada. Este pede GET /status e espera { "mural": "no ar" }, mas o app ainda responde "fora do ar". A falha diz o que veio e o que era esperado, e isso quase sempre aponta onde mexer.',
    example: {
      file: 'Terminal',
      code: [
        '$ bun run test',
        'error: Requisição 1 (GET /status): corpo diferente do esperado. Esperado {"mural":"no ar"}, recebido {"mural":"fora do ar"}',
        '(fail) Etapa 1: A máquina > GET /status diz que o mural está no ar',
        '',
        ' 0 pass',
        ' 1 fail',
      ].join('\n'),
      note: 'A linha (fail) diz qual teste falhou; a linha error, o que veio e o que era esperado.',
    },
    docs: ['bun-test'],
  },
  {
    title: 'Conserte e rode de novo',
    do: 'Em src/index.ts, troque "fora do ar" por "no ar", salve e rode bun run test de novo.',
    learn: 'Esse é o ciclo de todo o curso: rodar os testes, ler a falha, mudar o código e rodar de novo. Quando tudo passa, o resumo no fim mostra 0 fail.',
  },
  {
    title: 'Envie o projeto',
    do: 'Em Envie para conferir, envie a pasta do kit. A conferência roda os testes de novo.',
    learn:
      'A conferência roda os mesmos testes do kit, num banco novo, e nas próximas entregas soma testes escondidos. Passou, a entrega ganha as estrelas e a próxima abre.',
    check: { kind: 'request', path: '/status', status: 200, body: { mural: 'no ar' } },
  },
]

const maquina: Stage = {
  id: 'maquina',
  title: 'A máquina',
  statement: 'Prepare a máquina: instale o Bun, abra o kit na sua IDE, veja o teste do mural falhar e faça ele passar.',
  rules: ['RN-1. GET /status responde 200 com { "mural": "no ar" }.'],
  contract: [{ endpoint: 'GET /status', output: '200 { "mural": "no ar" }' }],
  steps: PASSOS_MAQUINA,
  files: ['src/index.ts'],
  tests: [{ name: 'GET /status diz que o mural está no ar', requests: [{ request: { path: '/status' }, expect: { status: 200, body: { mural: 'no ar' } } }] }],
  hints: [
    'Sem o Bun, o terminal diz que o comando não existe: instale pela página oficial e abra um terminal novo.',
    'Rode os comandos dentro da pasta do kit, onde está o package.json. No VS Code, Terminal > Novo terminal já abre nela.',
    'O teste espera { "mural": "no ar" }: em src/index.ts, troque "fora do ar" por "no ar", salve e rode bun run test de novo.',
  ],
  explanation:
    'Todo o curso segue esse ciclo: rodar os testes, ler a falha, mudar o código e rodar de novo. O Bun roda a API e os testes, a IDE edita, e a conferência repete os testes num banco novo.',
  reference: ref(0),
  review: {
    concepts: ['bun-instalar', 'bun-install', 'bun-test'],
    questions: [
      {
        id: 'install',
        text: 'O que bun install faz?',
        options: ['Baixa os pacotes que o package.json pede', 'Roda os testes da entrega', 'Envia o projeto para a conferência'],
        answer: 0,
        why: 'bun install lê o package.json e baixa os pacotes para node_modules; os testes rodam com bun run test.',
        step: 'Instale as dependências',
      },
      {
        id: 'falha',
        text: 'O teste falhou dizendo: esperado "no ar", recebido "fora do ar". Onde você mexe?',
        options: ['No teste, para esperar "fora do ar"', 'No código da API, para responder "no ar"', 'Em lugar nenhum: rodar de novo resolve'],
        answer: 1,
        why: 'O teste descreve o que o cliente pediu; quem muda é o código, até a resposta bater com a esperada.',
        step: 'Rode os testes e leia a falha',
      },
    ],
  },
}

// --- Entrega 1: primeira resposta ---

const PASSOS_OLA: GuidedStep[] = [
  {
    title: 'Pedido e resposta',
    do: 'Leia o contrato acima: ele diz o método, o caminho e a resposta de GET /ola.',
    learn:
      'O app da turma conversa com a API por [HTTP](http-visao). Cada pedido leva um método (GET lê) e um caminho (/ola), e a resposta volta com um [status](status-http) (200 é deu certo) e um corpo. Nesta entrega, GET /ola responde { "mensagem": "olá" }.',
    docs: ['http-visao', 'status-http'],
  },
  {
    title: 'Uma rota: método, caminho e resposta',
    do: 'Em src/index.ts, crie GET /ola seguindo o padrão do exemplo, que responde outra coisa em outro caminho.',
    learn:
      'Uma rota liga um método e um caminho a uma função que monta a resposta. [app.get](hono-rotas) registra um GET, e [c.json](hono-json) responde o objeto em JSON, com status 200.',
    example: {
      code: '// Exemplo: GET /tchau responde { "despedida": "até logo" }\napp.get(\'/tchau\', (c) => c.json({ despedida: \'até logo\' }))',
      note: 'A sua rota é GET /ola, e a resposta é { "mensagem": "olá" }.',
    },
    docs: ['hono-rotas', 'hono-json'],
    check: { kind: 'file', path: 'src/index.ts', contains: ["app.get('/ola'"] },
    byFramework: {
      fetch: {
        learn: 'No fetch puro, uma rota é um if que confere o método e o caminho. [Response.json](fetch-json) responde o objeto em JSON, com status 200.',
        example: {
          code: "// Exemplo: GET /tchau responde { \"despedida\": \"até logo\" }\nif (req.method === 'GET' && pathname === '/tchau') return Response.json({ despedida: 'até logo' })",
          note: 'A sua rota é GET /ola, e a resposta é { "mensagem": "olá" }.',
        },
        docs: ['fetch-rotear', 'fetch-json'],
        check: { kind: 'file', path: 'src/index.ts', contains: ["pathname === '/ola'"] },
      },
    },
  },
  {
    title: 'Veja a resposta no navegador',
    do: 'No terminal, rode bun start e abra http://localhost:3000/ola no navegador.',
    learn:
      '[bun start](bun-run) sobe a sua API na sua máquina, na porta 3000. O navegador faz um GET no endereço que você digita e mostra o corpo da resposta. Ctrl+C no terminal para a API.',
    docs: ['bun-run'],
  },
  {
    title: 'Teste na aba Requisição',
    do: 'Envie o projeto e clique em Testar agora: a aba Requisição manda GET /ola e mostra status, cabeçalhos e corpo.',
    learn:
      'A aba Requisição é um cliente HTTP: você escolhe o método e o caminho e vê a resposta inteira. O cabeçalho [Content-Type](content-type) diz o formato do corpo, e c.json já põe application/json.',
    docs: ['content-type'],
    check: { kind: 'request', path: '/ola', status: 200, body: { mensagem: 'olá' } },
    byFramework: {
      fetch: {
        learn:
          'A aba Requisição é um cliente HTTP: você escolhe o método e o caminho e vê a resposta inteira. O cabeçalho [Content-Type](content-type) diz o formato do corpo, e Response.json já põe application/json.',
      },
    },
  },
  {
    title: 'Rode os testes e envie',
    do: 'Rode bun run test e, passando, envie o projeto.',
    learn: 'O teste do kit confere o status e o corpo de GET /ola. Escondida, a conferência também confere o Content-Type, a regra RN-3.',
  },
]

const primeiraResposta: Stage = {
  id: 'primeira-resposta',
  title: 'Primeira resposta',
  statement: 'Crie GET /ola, que responde { "mensagem": "olá" }, e veja a resposta no navegador e nos testes.',
  rules: ['RN-2. GET /ola responde 200 com { "mensagem": "olá" }.', 'RN-3. A resposta avisa que é JSON, no cabeçalho Content-Type: application/json.'],
  contract: [{ endpoint: 'GET /ola', output: '200 { "mensagem": "olá" }' }],
  tools: ['requisicao'],
  steps: PASSOS_OLA,
  files: ['src/index.ts'],
  tests: [{ name: 'GET /ola responde 200 com a mensagem', requests: [{ request: { path: '/ola' }, expect: { status: 200, body: { mensagem: 'olá' } } }] }],
  hidden: [
    {
      name: 'RN-3: a resposta avisa que é JSON (Content-Type: application/json)',
      requests: [{ request: { path: '/ola' }, expect: { status: 200, headers: { 'Content-Type': 'application/json' } } }],
    },
  ],
  hints: [
    'O caminho é /ola, minúsculo, e o método é GET. A resposta é o objeto { mensagem: "olá" }, com acento.',
    'Responda com c.json (Hono) ou Response.json (fetch puro): os dois põem o Content-Type: application/json. Montar o texto com JSON.stringify não põe.',
    'Hono: app.get("/ola", (c) => c.json({ mensagem: "olá" })). Fetch puro: if (req.method === "GET" && pathname === "/ola") return Response.json({ mensagem: "olá" }).',
  ],
  explanation:
    'Toda conversa com uma API é assim: um método e um caminho vão, um status, cabeçalhos e um corpo voltam. O Content-Type diz ao app como ler o corpo; sem ele, o app recebe um texto, e não um objeto.',
  reference: ref(1),
  review: {
    concepts: ['http-visao', 'hono-rotas', 'fetch-rotear', 'status-http', 'content-type'],
    questions: [
      {
        id: 'metodo',
        text: 'Em GET /ola, o que é GET e o que é /ola?',
        options: ['GET é o método, /ola é o caminho', 'GET é o status, /ola é o corpo', 'GET é o servidor, /ola é a porta'],
        answer: 0,
        why: 'Uma requisição HTTP leva um método (GET lê, POST cria) e um caminho; a rota casa os dois.',
        step: 'Pedido e resposta',
      },
      {
        id: 'status',
        text: 'O que o status 200 diz?',
        options: ['Que o pedido deu certo', 'Que a rota não existe', 'Que o corpo tem 200 caracteres'],
        answer: 0,
        why: 'Os status de 200 a 299 dizem que deu certo; 404, que você vai usar adiante, diz que o caminho não existe.',
        step: 'Pedido e resposta',
      },
      {
        id: 'content-type',
        text: 'Para que serve o cabeçalho Content-Type: application/json?',
        options: ['Diz ao app que o corpo é JSON', 'Deixa a resposta mais rápida', 'Protege a API de ataques'],
        answer: 0,
        why: 'O Content-Type diz o formato do corpo; com application/json, o app lê um objeto, e não um texto.',
        step: 'Teste na aba Requisição',
      },
    ],
  },
}

// --- Entrega 2: TypeScript que serve ---

const PASSOS_TYPESCRIPT: GuidedStep[] = [
  {
    title: 'Tipos: o formato de cada valor',
    do: 'Crie src/saudacao.ts na sua IDE e escreva nele a interface Saudacao, com o campo mensagem do tipo string.',
    learn:
      'TypeScript é JavaScript com [tipos](ts-tipos): você diz que um valor é string, e a IDE avisa, antes de rodar, quando algo não bate. Uma interface descreve um objeto: os campos que ele tem e o tipo de cada um.',
    example: {
      file: 'src/despedida.ts',
      code: '// Exemplo: o formato de uma despedida\nexport interface Despedida {\n  texto: string\n}',
      note: 'A sua interface se chama Saudacao, e o campo é mensagem.',
    },
    docs: ['ts-tipos'],
    check: { kind: 'file', path: 'src/saudacao.ts', contains: ['interface Saudacao', 'mensagem: string'] },
  },
  {
    title: 'Uma função com tipos',
    do: 'Em src/saudacao.ts, escreva export function saudacao(nome), que devolve { mensagem: "olá, Ana" } com nome e { mensagem: "olá" } sem nome.',
    learn:
      'Uma [função](ts-funcoes) recebe valores e devolve um resultado. Em nome?: string, o ? diz que o nome pode não vir, e o : Saudacao depois dos parênteses diz o que ela devolve. A [template string](template-string), entre crases, encaixa o nome no texto.',
    example: {
      file: 'src/despedida.ts',
      code: '// Exemplo: com nome, "até logo, Ana"; sem nome, só "até logo"\nexport function despedida(nome?: string): Despedida {\n  if (!nome) return { texto: \'até logo\' }\n  return { texto: `até logo, ${nome}` }\n}',
    },
    docs: ['ts-funcoes', 'template-string'],
    check: { kind: 'file', path: 'src/saudacao.ts', contains: ['export function saudacao(nome'] },
    byFramework: {
      fetch: {
        learn:
          'Uma [função](ts-funcoes) recebe valores e devolve um resultado. Em nome: string | null, o | diz que o nome é texto ou null, que é o que o fetch puro dá quando ele não vem; o : Saudacao depois dos parênteses diz o que ela devolve. A [template string](template-string), entre crases, encaixa o nome no texto.',
        example: {
          file: 'src/despedida.ts',
          code: '// Exemplo: com nome, "até logo, Ana"; sem nome, só "até logo"\nexport function despedida(nome: string | null): Despedida {\n  if (!nome) return { texto: \'até logo\' }\n  return { texto: `até logo, ${nome}` }\n}',
        },
      },
    },
  },
  {
    title: 'Leia o nome da URL',
    do: 'Em src/index.ts, importe saudacao e faça GET /ola responder com ela, lendo o nome da query string.',
    learn:
      'O que vem depois do ? na URL é a [query string](hono-query): em /ola?nome=Ana, nome vale Ana. c.req.query("nome") lê o valor, e devolve undefined quando ele não vem. O [import](ts-modulos) traz para o index a função que src/saudacao.ts exporta.',
    example: {
      code: "import { despedida } from './despedida'\n\n// Exemplo: GET /tchau?nome=Ana responde { \"texto\": \"até logo, Ana\" }\napp.get('/tchau', (c) => c.json(despedida(c.req.query('nome'))))",
      note: 'A sua rota é GET /ola, e a função é saudacao.',
    },
    docs: ['hono-query', 'ts-modulos'],
    check: { kind: 'request', path: '/ola?nome=Ana', status: 200, body: { mensagem: 'olá, Ana' } },
    byFramework: {
      fetch: {
        learn:
          'O que vem depois do ? na URL é a [query string](fetch-query): em /ola?nome=Ana, nome vale Ana. searchParams.get("nome") lê o valor, e devolve null quando ele não vem. O [import](ts-modulos) traz para o index a função que src/saudacao.ts exporta.',
        example: {
          code: "import { despedida } from './despedida'\n\n// Exemplo: GET /tchau?nome=Ana responde { \"texto\": \"até logo, Ana\" }\nconst { pathname, searchParams } = new URL(req.url)\nif (req.method === 'GET' && pathname === '/tchau') return Response.json(despedida(searchParams.get('nome')))",
          note: 'A sua rota é GET /ola, e a função é saudacao.',
        },
        docs: ['fetch-query', 'ts-modulos'],
      },
    },
  },
  {
    title: 'Rode os testes, os de antes também',
    do: 'Rode bun run test e bun run test:historico, que roda os testes das entregas que já passaram, e envie.',
    learn:
      'Os testes do kit pedem /ola?nome=Ana e /ola?nome=Bia. Mudar uma rota pode quebrar o que já funcionava: o test:historico confere que /ola sem nome continua respondendo "olá". A conferência ainda manda, escondido, um nome com espaço e acento.',
    docs: ['bun-test'],
  },
]

const typescript: Stage = {
  id: 'typescript',
  title: 'TypeScript que serve',
  statement: 'Escreva a função saudacao(nome) em src/saudacao.ts e use em GET /ola?nome=Ana, que responde { "mensagem": "olá, Ana" }.',
  rules: ['RN-4. GET /ola?nome=Ana responde 200 com { "mensagem": "olá, Ana" }.', 'RN-5. Sem nome, a mensagem continua "olá".'],
  contract: [
    { endpoint: 'GET /ola?nome=Ana', output: '200 { "mensagem": "olá, Ana" }' },
    { endpoint: 'GET /ola', output: '200 { "mensagem": "olá" }' },
  ],
  steps: PASSOS_TYPESCRIPT,
  files: ['src/index.ts', 'src/saudacao.ts'],
  tests: [
    {
      name: 'GET /ola?nome= responde com o nome que veio',
      requests: [
        { request: { path: '/ola?nome=Ana' }, expect: { status: 200, body: { mensagem: 'olá, Ana' } } },
        { request: { path: '/ola?nome=Bia' }, expect: { status: 200, body: { mensagem: 'olá, Bia' } } },
      ],
    },
  ],
  hidden: [
    { name: 'RN-5: sem nome, a mensagem continua "olá"', requests: [{ request: { path: '/ola' }, expect: { status: 200, body: { mensagem: 'olá' } } }] },
    {
      name: 'RN-4: um nome com espaço e acento chega inteiro',
      requests: [{ request: { path: '/ola?nome=Maria%20Jos%C3%A9' }, expect: { status: 200, body: { mensagem: 'olá, Maria José' } } }],
    },
  ],
  hints: [
    'A função fica em src/saudacao.ts, exportada com export, e o index importa: import { saudacao } from "./saudacao".',
    'Sem nome, c.req.query devolve undefined (no fetch puro, searchParams.get devolve null): confira com if (!nome) antes de montar "olá, " com o nome.',
    'export function saudacao(nome?: string): Saudacao { if (!nome) return { mensagem: "olá" }; return { mensagem: `olá, ${nome}` } }. No fetch puro, nome: string | null.',
  ],
  explanation:
    'Os tipos descrevem o formato dos dados antes de a API rodar: a interface diz o que a resposta tem, e a assinatura da função diz o que entra e o que sai. Com a regra em saudacao, longe da rota, o index só liga caminhos.',
  reference: ref(2),
  review: {
    concepts: ['ts-tipos', 'ts-funcoes', 'template-string', 'hono-query', 'fetch-query', 'ts-modulos'],
    questions: [
      {
        id: 'sem-nome',
        text: 'Por que saudacao confere se o nome veio antes de montar a mensagem?',
        options: ['Porque sem nome a mensagem viraria "olá, undefined"', 'Porque o TypeScript exige um if em toda função', 'Para a resposta ficar mais rápida'],
        answer: 0,
        why: 'Quando a URL não traz nome, o valor é undefined (null no fetch puro); sem o if, ele entraria no texto.',
        step: 'Uma função com tipos',
      },
      {
        id: 'interface',
        text: 'O que interface Saudacao { mensagem: string } faz?',
        options: ['Descreve o formato do objeto: um campo mensagem com texto', 'Cria a rota GET /ola', 'Guarda a mensagem no banco'],
        answer: 0,
        why: 'Uma interface só descreve um formato: o TypeScript confere que todo objeto Saudacao tem mensagem, e ela some quando o código roda.',
        step: 'Tipos: o formato de cada valor',
      },
      {
        id: 'query',
        text: 'Em /ola?nome=Ana, onde está o nome?',
        options: ['Na query string, depois do ?', 'No caminho, antes do ?', 'No corpo da requisição'],
        answer: 0,
        why: 'O que vem depois do ? é a query string: pares nome=valor que o GET leva na própria URL.',
        step: 'Leia o nome da URL',
      },
    ],
  },
}

// --- Entrega 3: quando dá errado ---

const PASSOS_ERROS: GuidedStep[] = [
  {
    title: 'Status de erro: 4xx e 5xx',
    do: 'Leia as regras RN-6 e RN-7: elas dizem quando responder 400 e quando responder 404.',
    learn:
      'Nem todo pedido dá certo, e o [status](status-http) conta o que houve. 4xx é culpa do pedido: [400](status-400) para dados inválidos, [404](status-404) para o que não existe. 5xx é culpa da API, quando o código quebra.',
    docs: ['status-http', 'status-400', 'status-404'],
  },
  {
    title: 'Uma função para todo erro',
    do: 'Crie src/erros.ts com export function erro(status, mensagem), que responde { "erro": mensagem } com o status recebido.',
    learn:
      'Os dois erros têm o mesmo formato, { "erro": "o que deu errado" }, e uma função só monta os dois. Cada rota diz o status e o texto, e o formato fica num lugar. Um [Response](response-pronta) recebe o status no segundo argumento, no Hono e no fetch puro.',
    example: {
      file: 'src/respostas.ts',
      code: '// Exemplo: uma resposta de sucesso com qualquer status\nexport function pronto(status: number, dados: unknown): Response {\n  return Response.json({ dados }, { status })\n}',
      note: 'A sua função se chama erro, recebe a mensagem e responde { "erro": mensagem }.',
    },
    docs: ['response-pronta'],
    check: { kind: 'file', path: 'src/erros.ts', contains: ['export function erro('] },
  },
  {
    title: 'Nome vazio: 400',
    do: 'Em GET /ola, responda erro(400, "O nome não pode ser vazio.") quando o nome vier vazio ou só com espaços. Sem nome, continua "olá".',
    learn:
      'Validar é conferir o pedido antes de usar. Em /ola?nome=, o nome veio, mas vazio, e isso é diferente de não vir (undefined). [trim](string-trim) tira os espaços das pontas, então "  " também conta como vazio.',
    example: {
      code: "// Exemplo: em GET /tchau, um apelido vazio é erro, e sem apelido tudo bem\nconst apelido = c.req.query('apelido')\nif (apelido !== undefined && apelido.trim() === '') return erro(400, 'O apelido não pode ser vazio.')",
    },
    docs: ['string-trim'],
    check: { kind: 'request', path: '/ola?nome=', status: 400, body: { erro: 'O nome não pode ser vazio.' } },
    byFramework: {
      fetch: {
        learn:
          'Validar é conferir o pedido antes de usar. Em /ola?nome=, o nome veio, mas vazio, e isso é diferente de não vir (null). [trim](string-trim) tira os espaços das pontas, então "  " também conta como vazio.',
        example: {
          code: "// Exemplo: em GET /tchau, um apelido vazio é erro, e sem apelido tudo bem\nconst apelido = searchParams.get('apelido')\nif (apelido !== null && apelido.trim() === '') return erro(400, 'O apelido não pode ser vazio.')",
        },
      },
    },
  },
  {
    title: 'Rota que não existe: 404',
    do: 'Faça todo caminho sem rota responder erro(404, "Rota não encontrada.").',
    learn:
      'Um caminho sem rota também merece um erro no mesmo formato. [app.notFound](hono-notfound) define a resposta de todo pedido que nenhuma rota pegou; sem ele, o Hono responde um texto.',
    example: {
      code: "// Exemplo: o que responder quando nenhuma rota pega o pedido\napp.notFound((c) => c.text('Nada aqui.', 404))",
      note: 'A sua resposta é o erro 404 no formato do mural, com erro(...).',
    },
    docs: ['hono-notfound'],
    check: { kind: 'request', path: '/nada', status: 404, body: { erro: 'Rota não encontrada.' } },
    byFramework: {
      fetch: {
        learn:
          'Um caminho sem rota também merece um erro no mesmo formato. No fetch puro, o último return responde todo pedido que nenhum if pegou: é ali que entra o [404](status-404).',
        example: {
          code: "// Exemplo: o fim do fetch, quando nenhum if pegou o pedido\nreturn new Response('Nada aqui.', { status: 404 })",
          note: 'A sua resposta é o erro 404 no formato do mural, com erro(...).',
        },
        docs: ['status-404'],
      },
    },
  },
  {
    title: 'Quando a API quebra: o Console',
    do: 'Envie o projeto e abra a aba Console: cada requisição deixa uma linha com o método, o caminho e o status.',
    learn:
      'Um erro no código, como ler um campo de algo que é undefined, vira status 500: a culpa é da API, e não do pedido. A aba Console mostra cada requisição e, num 500, a mensagem e a linha do erro. Um [console.log](console-log) no código também escreve ali, e mostra o valor de uma variável.',
    docs: ['console-log'],
  },
  {
    title: 'Rode os testes e envie',
    do: 'Rode bun run test e bun run test:historico e envie o projeto.',
    learn: 'Os testes do kit pedem /ola?nome= e /nada. Escondido, a conferência manda um nome só de espaços e confere que /ola sem nome continua "olá".',
  },
]

const ERRO_NOME = { erro: 'O nome não pode ser vazio.' }

const erros: Stage = {
  id: 'erros',
  title: 'Quando dá errado',
  statement: 'Responda com erro quando o pedido não serve: nome vazio leva 400, e rota que não existe leva 404, os dois com um JSON de erro.',
  rules: [
    'RN-6. Um nome vazio, ou só de espaços, responde 400 com { "erro": "O nome não pode ser vazio." }.',
    'RN-7. Uma rota que não existe responde 404 com { "erro": "Rota não encontrada." }.',
  ],
  contract: [
    { endpoint: 'GET /ola?nome=Ana', output: '200 { "mensagem": "olá, Ana" }', errors: '400 com nome vazio (RN-6)' },
    { endpoint: 'GET /nada', output: '404 { "erro": "Rota não encontrada." }' },
  ],
  tools: ['console'],
  steps: PASSOS_ERROS,
  files: ['src/index.ts', 'src/saudacao.ts', 'src/erros.ts'],
  tests: [
    { name: 'nome vazio responde 400 com o erro', requests: [{ request: { path: '/ola?nome=' }, expect: { status: 400, body: ERRO_NOME } }] },
    {
      name: 'rota que não existe responde 404 com o erro',
      requests: [{ request: { path: '/nada' }, expect: { status: 404, body: { erro: 'Rota não encontrada.' } } }],
    },
  ],
  hidden: [
    { name: 'RN-6: um nome só de espaços também é vazio', requests: [{ request: { path: '/ola?nome=%20%20' }, expect: { status: 400, body: ERRO_NOME } }] },
    {
      name: 'RN-6: sem nome não é vazio, e /ola continua "olá"',
      requests: [{ request: { path: '/ola' }, expect: { status: 200, body: { mensagem: 'olá' } } }],
    },
  ],
  hints: [
    'Os dois erros têm o mesmo formato: { "erro": "texto" }, com o status certo. Uma função erro(status, mensagem) em src/erros.ts evita escrever isso duas vezes.',
    'Vazio não é ausente: /ola?nome= traz nome igual a "", e /ola traz undefined (null no fetch puro). Confira nome.trim() === "" só quando o nome veio.',
    'Hono: app.notFound(() => erro(404, "Rota não encontrada.")). Fetch puro: o último return do fetch vira return erro(404, "Rota não encontrada.").',
  ],
  explanation:
    'Um bom erro diz ao app o que aconteceu: o status (400 é culpa do pedido, 404 é algo que não existe, 500 é culpa da API) e um corpo no mesmo formato em todas as rotas. Validar antes de usar impede que um pedido errado vire um 500 ou uma resposta sem sentido.',
  reference: ref(3),
  review: {
    concepts: ['status-400', 'status-404', 'string-trim', 'hono-notfound', 'console-log'],
    questions: [
      {
        id: '400-404',
        text: 'Qual status responde um nome vazio, e qual responde um caminho que não existe?',
        options: ['400 para o nome vazio, 404 para o caminho', '404 para o nome vazio, 400 para o caminho', '500 para os dois'],
        answer: 0,
        why: '400 diz que o pedido veio com dados inválidos; 404 diz que o que se pediu não existe.',
        step: 'Status de erro: 4xx e 5xx',
      },
      {
        id: 'vazio',
        text: 'Por que /ola sem nome responde "olá", mas /ola?nome= responde 400?',
        options: ['Sem nome o valor é undefined; com nome= ele é um texto vazio', 'Porque o 400 só vale para POST', 'Porque a query string é ignorada sem o ?'],
        answer: 0,
        why: 'Ausente e vazio são valores diferentes: undefined (null no fetch puro) e "". A regra pede erro só para o nome que veio vazio.',
        step: 'Nome vazio: 400',
      },
      {
        id: '500',
        text: 'A API respondeu 500. De quem é o erro?',
        options: ['Da API: algo quebrou no código', 'Do pedido: os dados vieram errados', 'Do navegador'],
        answer: 0,
        why: 'Os 5xx são erros do servidor, e os 4xx, do pedido. O Console mostra a mensagem e a linha do erro.',
        step: 'Quando a API quebra: o Console',
      },
    ],
  },
}

export const cursoFundamentos: ProjectCourse = {
  id: 'fundamentos',
  title: 'Fundamentos: Mural de recados',
  summary: 'Para começar do zero: a máquina, a primeira rota, TypeScript e os erros de uma API de mural de recados, um conceito por entrega.',
  blank: true,
  starterFiles: PRIMEIRO_APP,
  stages: [maquina, primeiraResposta, typescript, erros],
}
