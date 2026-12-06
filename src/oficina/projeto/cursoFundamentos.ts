// Course "Fundamentos: Mural de recados" (#235, #243, #244): the Oficina's first course, from the machine to a route that writes to the database.
// Steps at the example level in deliveries 1 to 3 and the gap level in 4 and 5 (spec decision 2); no exact example, no "Digite".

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

// --- Entrega 4: uma tabela (nível lacuna: o esqueleto do seu arquivo, com /* … */ onde entra a parte nova) ---

const RECADOS_SEED = "INSERT INTO recados (autor, texto) VALUES ('Ana', 'Oi, turma'), ('Bia', 'Amanhã tem prova');"
const PROFESSORA = { id: 1, autor: 'Professora', texto: 'Bem-vindos ao mural!' }
const ANA = { id: 2, autor: 'Ana', texto: 'Oi, turma' }
const BIA = { id: 3, autor: 'Bia', texto: 'Amanhã tem prova' }

const lacunaRecados = (tipo: string) =>
  [
    "import type { Env } from './env'",
    '',
    'export interface Recado {',
    '  /* id, autor e texto, cada um com o seu tipo */',
    '}',
    '',
    `export async function listarRecados(db: Env['db'], ${tipo}): Promise<Recado[]> {`,
    '  if (!autor) return db.query<Recado>(/* o SELECT de todos, em ordem de id */)',
    '  return db.query<Recado>(/* o SELECT só do autor */, [autor])',
    '}',
  ].join('\n')

const PASSOS_TABELA: GuidedStep[] = [
  {
    title: 'Uma migração cria a tabela',
    do: 'Crie migrations/001_recados.sql na sua IDE com a tabela recados: id serial, autor e texto, os dois text NOT NULL.',
    learn:
      'O banco guarda os dados em tabelas, e cada coluna tem um tipo. Uma [migração](sql-migracao) é um arquivo .sql que muda o banco, e o kit e a conferência rodam cada uma uma vez, em ordem de nome. serial PRIMARY KEY faz o banco numerar as linhas sozinho, e NOT NULL recusa uma linha sem o valor.',
    example: {
      file: 'migrations/001_recados.sql',
      code: 'CREATE TABLE recados (\n  id serial PRIMARY KEY,\n  /* as colunas autor e texto, as duas text NOT NULL */\n);',
    },
    docs: ['sql-migracao'],
    check: { kind: 'file', path: 'migrations/001_recados.sql', contains: ['CREATE TABLE recados'] },
  },
  {
    title: 'O recado da professora',
    do: 'Na mesma migração, depois da tabela, grave o recado da professora: autor "Professora", texto "Bem-vindos ao mural!".',
    learn:
      'O [INSERT](sql-insert) grava uma linha: as colunas entre parênteses e os valores na mesma ordem. O id fica de fora, porque o serial dá o próximo número. No SQL, um texto vai entre aspas simples.',
    example: { file: 'migrations/001_recados.sql', code: 'INSERT INTO recados (/* as colunas */) VALUES (/* os valores, na mesma ordem */);' },
    docs: ['sql-insert'],
    check: { kind: 'file', path: 'migrations/001_recados.sql', contains: ['INSERT INTO recados'] },
  },
  {
    title: 'Uma função consulta o banco',
    do: 'Crie src/recados.ts com a interface Recado e a função listarRecados(db, autor), que devolve os recados em ordem de id.',
    learn:
      '[db.query](db-query) roda um SQL e devolve as linhas como objetos; com <Recado>, o TypeScript sabe o formato de cada uma. O banco demora a responder, então a função é [async](async-await) e quem a chama espera com await. Sem [ORDER BY](order-by), o banco devolve as linhas em qualquer ordem.',
    example: { file: 'src/recados.ts', code: lacunaRecados('autor?: string') },
    docs: ['db-query', 'async-await', 'order-by'],
    check: { kind: 'file', path: 'src/recados.ts', contains: ['export async function listarRecados('] },
    byFramework: { fetch: { example: { file: 'src/recados.ts', code: lacunaRecados('autor: string | null') } } },
  },
  {
    title: 'Só os de um autor, com $1',
    do: 'No SELECT com autor, use WHERE autor = $1 e passe o autor na lista de params, nunca colado no texto do SQL.',
    learn:
      'Colar no SQL o que veio da URL deixa quem pediu escrever SQL: é a [SQL injection](sql-injecao). Com $1, o valor chega ao banco separado do comando, e um autor com aspas é só um nome que não existe. A conferência manda, escondido, um autor assim.',
    docs: ['sql-injecao'],
    check: { kind: 'file', path: 'src/recados.ts', contains: ['WHERE autor = $1'] },
  },
  {
    title: 'A rota GET /recados',
    do: 'Em src/index.ts, crie GET /recados, que responde com listarRecados e lê o autor da query string.',
    learn:
      'O banco do jogo chega à rota em c.env.db, com o tipo de src/env.ts. A rota também é async: await listarRecados(...) só segue quando as linhas chegam, e então c.json responde a lista.',
    example: { code: "app.get('/recados', async (c) => c.json(await listarRecados(/* o banco e o autor da query string */)))" },
    docs: ['async-await'],
    check: { kind: 'request', path: '/recados?autor=Ana', status: 200, body: [ANA] },
    byFramework: {
      fetch: {
        learn:
          'O banco do jogo chega como segundo argumento do fetch, em env.db: a assinatura fica fetch(req: Request, env: Env). await listarRecados(...) só segue quando as linhas chegam, e então Response.json responde a lista.',
        example: {
          code: "async fetch(req: Request, env: Env): Promise<Response> {\n  // …\n  if (req.method === 'GET' && pathname === '/recados') return Response.json(await listarRecados(/* o banco e o autor */))",
        },
      },
    },
  },
  {
    title: 'Rode os testes e envie',
    do: 'Rode bun run test e bun run test:historico e envie o projeto.',
    learn:
      'Antes de cada teste, o kit cria um banco novo, roda as migrações e grava os recados de Ana e Bia. Escondido, a conferência pede um autor sem recados e um autor com aspas.',
  },
]

const tabela: Stage = {
  id: 'tabela',
  title: 'Uma tabela',
  statement: 'Crie a tabela recados numa migração e faça GET /recados listar os recados do banco, ou só os de um autor com ?autor=.',
  rules: [
    'RN-8. Cada recado tem id, autor e texto, na tabela recados; o recado da professora já vem no mural.',
    'RN-9. GET /recados responde 200 com a lista de recados, em ordem de id.',
    'RN-10. GET /recados?autor=Ana responde só os recados de Ana; um autor sem recados responde 200 com [].',
  ],
  contract: [
    { endpoint: 'GET /recados', output: '200 [{ "id": 1, "autor": "Professora", "texto": "Bem-vindos ao mural!" }, …]' },
    { endpoint: 'GET /recados?autor=Ana', output: '200 [{ "id": 2, "autor": "Ana", "texto": "Oi, turma" }]' },
  ],
  steps: PASSOS_TABELA,
  files: ['migrations/001_recados.sql', 'src/recados.ts', 'src/index.ts'],
  seed: RECADOS_SEED,
  tests: [
    {
      name: 'GET /recados lista os recados em ordem de id',
      requests: [{ request: { path: '/recados' }, expect: { status: 200, body: [PROFESSORA, ANA, BIA] } }],
    },
    { name: 'GET /recados?autor=Ana lista só os de Ana', requests: [{ request: { path: '/recados?autor=Ana' }, expect: { status: 200, body: [ANA] } }] },
  ],
  hidden: [
    {
      name: "RN-10: um autor com aspas é só um nome (' OR '1'='1 não lista tudo)",
      requests: [{ request: { path: '/recados?autor=%27%20OR%20%271%27%3D%271' }, expect: { status: 200, body: [] } }],
    },
    { name: 'RN-10: um autor sem recados responde 200 com []', requests: [{ request: { path: '/recados?autor=Caio' }, expect: { status: 200, body: [] } }] },
  ],
  hints: [
    'A migração cria a tabela e grava o recado da professora: CREATE TABLE recados (id serial PRIMARY KEY, autor text NOT NULL, texto text NOT NULL) e um INSERT.',
    'A consulta é async: na rota, use await listarRecados(...). Sem ORDER BY id, a ordem da lista não é garantida.',
    'Com autor: db.query("SELECT id, autor, texto FROM recados WHERE autor = $1 ORDER BY id", [autor]). Nunca monte o SQL somando o autor ao texto.',
  ],
  explanation:
    'Uma tabela guarda os dados entre as requisições, e a migração diz como ela é. A API conversa com o banco por SQL, espera a resposta com await e passa os valores do pedido por $1, para que nenhum texto vire comando.',
  reference: ref(4),
  review: {
    concepts: ['sql-migracao', 'sql-insert', 'db-query', 'async-await', 'order-by', 'sql-injecao'],
    questions: [
      {
        id: 'injecao',
        text: 'Por que o autor entra por $1, e não colado no texto do SQL?',
        options: ['Para o valor nunca virar parte do comando', 'Porque o SQL fica mais curto', 'Porque o Postgres não aceita aspas'],
        answer: 0,
        why: "Colado, um autor como ' OR '1'='1 vira SQL e lista tudo; por $1, ele chega ao banco só como dado.",
        step: 'Só os de um autor, com $1',
      },
      {
        id: 'await',
        text: 'O que o await faz em await listarRecados(...)?',
        options: ['Espera o banco responder antes de seguir', 'Deixa a consulta mais rápida', 'Grava o recado no banco'],
        answer: 0,
        why: 'O banco demora a responder; o await pausa a função até as linhas chegarem, e só então a rota responde.',
        step: 'Uma função consulta o banco',
      },
      {
        id: 'migracao',
        text: 'Quando migrations/001_recados.sql roda?',
        options: ['Uma vez em cada banco novo, antes dos testes', 'A cada requisição', 'Só quando você envia o projeto'],
        answer: 0,
        why: 'Cada migração roda uma vez, em ordem de nome: o kit e a conferência preparam assim o banco novo de cada teste.',
        step: 'Uma migração cria a tabela',
      },
    ],
  },
}

// --- Entrega 5: rota e banco juntos ---

const ERRO_RECADO = { erro: 'Autor e texto são obrigatórios.' }
const TOTAL = 'SELECT count(*)::int AS total FROM recados'
const CAIO = { autor: 'Caio', texto: 'Cheguei' }

const lacunaRota: Record<'hono' | 'fetch', string> = {
  hono: [
    "app.post('/recados', async (c) => {",
    '  const novo = lerRecado(await c.req.json().catch(() => ({})))',
    '  /* sem novo, o erro 400; com novo, o recado criado, com o status 201 */',
    '})',
  ].join('\n'),
  fetch: [
    "if (req.method === 'POST' && pathname === '/recados') {",
    '  const novo = lerRecado(await req.json().catch(() => ({})))',
    '  /* sem novo, o erro 400; com novo, o recado criado, com { status: 201 } */',
    '}',
  ].join('\n'),
}

const PASSOS_RECADOS: GuidedStep[] = [
  {
    title: 'Conferir o corpo do pedido',
    do: 'Em src/recados.ts, escreva lerRecado(corpo), que devolve { autor, texto } quando os dois vêm como texto não vazio, e undefined se não.',
    learn:
      'No POST, os dados vêm no corpo, em JSON, e não na URL. Quem manda o corpo é o app, então pode faltar campo ou vir número no lugar de texto: o [tipo](ts-tipos) unknown obriga a conferir antes de usar. typeof diz o tipo de um valor, e [trim](string-trim) tira os espaços das pontas.',
    example: {
      file: 'src/recados.ts',
      code: [
        'export interface NovoRecado {',
        '  autor: string',
        '  texto: string',
        '}',
        '',
        'export function lerRecado(corpo: unknown): NovoRecado | undefined {',
        "  if (typeof corpo !== 'object' || corpo === null) return undefined",
        '  const { autor, texto } = corpo as Record<string, unknown>',
        '  /* autor e texto têm de ser string, e não vazios depois do trim */',
        '  return { autor: autor.trim(), texto: texto.trim() }',
        '}',
      ].join('\n'),
    },
    docs: ['ts-tipos', 'string-trim'],
    check: { kind: 'file', path: 'src/recados.ts', contains: ['export function lerRecado('] },
  },
  {
    title: 'Gravar e devolver o criado',
    do: 'Escreva criarRecado(db, novo), que grava o recado com INSERT e devolve a linha criada, com o id que o banco deu.',
    learn:
      'Com [RETURNING](returning), o INSERT devolve a linha gravada, e a API fica sabendo o id sem uma segunda consulta. db.query devolve uma lista, e o recado criado é o primeiro item.',
    example: {
      file: 'src/recados.ts',
      code: [
        "export async function criarRecado(db: Env['db'], novo: NovoRecado): Promise<Recado> {",
        '  const [recado] = await db.query<Recado>(/* o INSERT, com RETURNING */, [novo.autor, novo.texto])',
        '  return recado',
        '}',
      ].join('\n'),
    },
    docs: ['returning', 'sql-insert'],
    check: { kind: 'file', path: 'src/recados.ts', contains: ['export async function criarRecado(', 'RETURNING'] },
  },
  {
    title: 'A rota POST /recados',
    do: 'Em src/index.ts, crie POST /recados: confira o corpo com lerRecado, responda o erro 400 se ele não serve e 201 com o recado criado.',
    learn:
      '[c.req.json()](hono-body) lê o corpo como JSON; um corpo que não é JSON dá erro, e o .catch troca o erro por {}. O [201](status-201) diz que algo novo foi criado, e vai no segundo argumento de c.json.',
    example: { code: lacunaRota.hono },
    docs: ['hono-body', 'status-201'],
    check: { kind: 'request', method: 'POST', path: '/recados', send: { body: CAIO }, status: 201, body: { id: 4, ...CAIO } },
    byFramework: {
      fetch: {
        learn:
          '[req.json()](fetch-body) lê o corpo como JSON; um corpo que não é JSON dá erro, e o .catch troca o erro por {}. O [201](status-201) diz que algo novo foi criado, e vai em { status: 201 }, no segundo argumento de Response.json.',
        example: { code: lacunaRota.fetch },
        docs: ['fetch-body', 'status-201'],
      },
    },
  },
  {
    title: 'A mudança do cliente: o mais novo primeiro',
    do: 'A turma pediu o recado mais novo no topo: faça GET /recados listar do maior id para o menor.',
    learn:
      'Com [ORDER BY id DESC](order-by), o maior id, o último gravado, vem primeiro. Um pedido do cliente pode mudar o que já funcionava: o teste da entrega 4 no test:historico passa a falhar porque a regra mudou, e não por defeito. A conferência confere a ordem nova, e ela vale a terceira estrela.',
    docs: ['order-by'],
    check: { kind: 'file', path: 'src/recados.ts', contains: ['ORDER BY id DESC'] },
  },
  {
    title: 'O contrato na aba OpenAPI',
    do: 'Envie o projeto, teste as duas rotas na aba Requisição e abra a aba OpenAPI.',
    learn:
      'A aba OpenAPI descreve as rotas da sua API no formato [OpenAPI](openapi): o método, o caminho e o que cada uma responde. É o documento que quem vai usar a API lê, e ele também vai no kit.',
    docs: ['openapi'],
  },
  {
    title: 'Rode os testes e envie',
    do: 'Rode bun run test e envie o projeto.',
    learn:
      'Os testes do kit criam um recado e mandam um sem texto. Escondido, a conferência manda um texto só de espaços e confere que o recado novo aparece na lista.',
  },
]

const recados: Stage = {
  id: 'recados',
  title: 'Rota e banco juntos',
  statement: 'Crie POST /recados, que grava o recado que o app manda, e atenda o cliente: o mural agora mostra o mais novo primeiro.',
  rules: [
    'RN-11. POST /recados com { autor, texto } grava o recado e responde 201 com ele, já com o id.',
    'RN-12. Sem autor ou sem texto, ou com um deles vazio ou só de espaços, responde 400 com { "erro": "Autor e texto são obrigatórios." } e não grava nada.',
    'RN-13. Mudança do cliente: GET /recados lista do mais novo para o mais antigo.',
  ],
  contract: [
    {
      endpoint: 'POST /recados',
      input: '{ "autor": "Caio", "texto": "Cheguei" }',
      output: '201 { "id": 4, "autor": "Caio", "texto": "Cheguei" }',
      errors: '400 sem autor ou texto (RN-12)',
    },
    { endpoint: 'GET /recados', output: '200 [o mais novo primeiro, …] (RN-13)' },
  ],
  tools: ['openapi'],
  steps: PASSOS_RECADOS,
  files: ['src/recados.ts', 'src/index.ts'],
  seed: RECADOS_SEED,
  tests: [
    {
      name: 'POST /recados grava e responde 201 com o recado',
      requests: [{ request: { method: 'POST', path: '/recados', body: CAIO }, expect: { status: 201, body: { id: 4, ...CAIO } } }],
      db: { sql: 'SELECT autor, texto FROM recados WHERE id = 4', rows: [CAIO] },
    },
    {
      name: 'POST /recados sem texto responde 400 e não grava',
      requests: [{ request: { method: 'POST', path: '/recados', body: { autor: 'Caio' } }, expect: { status: 400, body: ERRO_RECADO } }],
      db: { sql: TOTAL, rows: [{ total: 3 }] },
    },
  ],
  hidden: [
    {
      name: 'RN-12: um texto só de espaços também é vazio',
      requests: [{ request: { method: 'POST', path: '/recados', body: { autor: 'Caio', texto: '   ' } }, expect: { status: 400, body: ERRO_RECADO } }],
      db: { sql: TOTAL, rows: [{ total: 3 }] },
    },
    {
      name: 'RN-11: o recado novo aparece em GET /recados',
      sequential: true,
      requests: [
        { request: { method: 'POST', path: '/recados', body: CAIO }, expect: { status: 201 } },
        { request: { path: '/recados?autor=Caio' }, expect: { status: 200, body: [{ id: 4, ...CAIO }] } },
      ],
    },
  ],
  change: [
    {
      name: 'RN-13: GET /recados mostra o mais novo primeiro',
      requests: [{ request: { path: '/recados' }, expect: { status: 200, body: [BIA, ANA, PROFESSORA] } }],
    },
  ],
  hints: [
    'O corpo do POST chega como unknown: lerRecado confere que autor e texto são string e não ficam vazios depois do trim, e devolve undefined se não.',
    'INSERT INTO recados (autor, texto) VALUES ($1, $2) RETURNING id, autor, texto devolve o recado criado; responda com ele e o status 201.',
    'A mudança do cliente é a ordem: nas duas consultas de listarRecados, troque ORDER BY id por ORDER BY id DESC.',
  ],
  explanation:
    'Uma API de verdade lê o pedido, confere, grava e responde o que gravou. O corpo vem de fora, então é conferido antes de chegar ao banco, e o 201 com o id diz ao app o que foi criado. Quando o cliente muda a regra, os testes mostram o que mudou junto.',
  reference: ref(5),
  review: {
    concepts: ['hono-body', 'fetch-body', 'returning', 'status-201', 'order-by'],
    questions: [
      {
        id: 'corpo',
        text: 'Num POST /recados, onde vêm o autor e o texto?',
        options: ['No corpo da requisição, em JSON', 'Na query string, depois do ?', 'No cabeçalho Content-Type'],
        answer: 0,
        why: 'O GET leva os dados na URL; o POST os leva no corpo, que a rota lê com c.req.json() (req.json() no fetch puro).',
        step: 'A rota POST /recados',
      },
      {
        id: '201',
        text: 'Por que POST /recados responde 201, e não 200?',
        options: ['O 201 diz que algo novo foi criado', 'O 201 diz que o pedido veio com erro', 'Porque um POST não pode responder 200'],
        answer: 0,
        why: 'O 200 diz que deu certo; o 201 diz que deu certo e que algo novo foi criado, devolvido no corpo.',
        step: 'A rota POST /recados',
      },
      {
        id: 'desc',
        text: 'O que ORDER BY id DESC muda em GET /recados?',
        options: ['O maior id, o mais novo, vem primeiro', 'Só os recados novos aparecem', 'Os recados saem em ordem alfabética'],
        answer: 0,
        why: 'DESC inverte a ordem: do maior id para o menor, e o último recado gravado vem no topo.',
        step: 'A mudança do cliente: o mais novo primeiro',
      },
    ],
  },
}

export const cursoFundamentos: ProjectCourse = {
  id: 'fundamentos',
  title: 'Fundamentos: Mural de recados',
  summary: 'Para começar do zero: a máquina, a primeira rota, TypeScript, os erros e o banco de uma API de mural de recados, um conceito por entrega.',
  blank: true,
  starterFiles: PRIMEIRO_APP,
  stages: [maquina, primeiraResposta, typescript, erros, tabela, recados],
}
