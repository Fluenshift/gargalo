// What each piece is and costs, and the glossary of terms the game uses.
// Plain data so the texts can be reviewed without reading components.
// Numbers must match SPECS in sim/model.ts.

import type { Kind } from './sim/model'

export interface Concept {
  /** One or two sentences. */
  whatIs: string
  whenToUse: string
  gains: string[]
  costs: string[]
  mistakes: string[]
  /** The piece's ficha: the mechanism inside, in two to four sentences, with no numbers (those come from SPECS). */
  howItWorks: string
  /** Services that do this job outside the game, each with its official page. */
  realWorld: { name: string; url: string }[]
  /** One sentence: what the engine models of this piece and what it leaves out. */
  simulated: string
}

export const CONCEPTS: Record<Kind, Concept> = {
  dns: {
    whatIs:
      'DNS que manda cada pessoa ao endereço vivo mais perto dela, em 2 ms. A resposta vale pelo TTL que você escolhe: 300 s ($30/mês), 60 s ($40) ou 5 s ($70).',
    whenToUse: 'Quando o público está em mais de uma região e você tem peças em cada uma delas.',
    gains: [
      'Cada pessoa vai para a região mais próxima, sem pagar a latência entre regiões.',
      'Se uma região cai, manda todo mundo para a próxima: o site segue no ar.',
      'TTL curto faz o desvio acontecer em segundos.',
    ],
    costs: [
      'Você paga as peças de cada região, em dobro ou mais.',
      'O desvio espera o TTL: até a resposta guardada vencer, a pessoa segue indo à região morta. TTL curto custa mais.',
      'Com um único banco primário, as escritas ainda cruzam até a região dele e param se ela cair.',
    ],
    mistakes: [
      'Ligar o DNS a peças de uma região só: ele não tem para onde desviar.',
      'Replicar servidores e esquecer os dados: o banco continua em um lugar.',
      'Deixar TTL de minutos e contar com failover rápido.',
    ],
    howItWorks:
      'Antes de abrir o site, o navegador pergunta ao DNS qual é o endereço do domínio. O DNS geográfico olha de onde vem a pergunta e devolve o endereço vivo mais perto. A resposta fica guardada no caminho pelo tempo do TTL, e só depois disso alguém pergunta de novo.',
    realWorld: [
      { name: 'Amazon Route 53', url: 'https://aws.amazon.com/route53/' },
      { name: 'Cloudflare DNS', url: 'https://www.cloudflare.com/application-services/products/dns/' },
    ],
    simulated:
      'O jogo modela a escolha da região mais perto e a espera do TTL antes do desvio; não modela a cadeia de servidores DNS nem o cache do navegador.',
  },
  client: {
    whatIs: 'As pessoas usando o sistema. Geram as requisições de cada fase: estáticos, leituras e escritas, em ondas que podem subir de repente.',
    whenToUse: 'Está sempre no desenho. Você só escolhe para onde o DNS aponta: uma única peça recebe todo o tráfego.',
    gains: ['Nada a ganhar aqui: é a demanda que o resto precisa aguentar.'],
    costs: ['Não custa nada, mas não perdoa: requisição perdida conta contra a disponibilidade.'],
    mistakes: [
      'Ficar com um único servidor quando o tráfego cresce: sem outro ao lado, ele vira ponto único de falha.',
      'Dimensionar pelo tráfego médio e esquecer o pico.',
    ],
    howItWorks:
      'Cada pessoa abre o app e dispara requisições: arquivos estáticos, leituras e escritas. O total por segundo muda ao longo da fase, e um pico pode chegar de uma vez. Para treinar isso fora do jogo, ferramentas de teste de carga fazem o papel dos usuários.',
    realWorld: [
      { name: 'k6', url: 'https://grafana.com/docs/k6/latest/' },
      { name: 'Locust', url: 'https://locust.io/' },
    ],
    simulated: 'O jogo gera o tráfego por segundo com a mistura de cada fase; não modela sessões, cliques nem a rede de cada pessoa.',
  },
  cdn: {
    whatIs: 'Rede de servidores perto das pessoas que guarda cópias de arquivos estáticos. Aqui responde 95% dos estáticos na borda, com até 100.000 req/s.',
    whenToUse: 'Quando boa parte do tráfego é imagem, script ou CSS. Fica na frente de tudo.',
    gains: ['Tira quase todo estático da origem por $25/mês.', 'Latência baixa: a resposta vem da borda.'],
    costs: [
      'Ajuda pouco nas leituras: guarda só 10% delas, e só as que vêm por REST. Escritas seguem para a origem.',
      'Arquivo trocado demora a aparecer até a cópia expirar.',
    ],
    mistakes: ['Esperar que a CDN salve um banco sobrecarregado.', 'Esquecer que os 5% que passam ainda chegam aos servidores.'],
    howItWorks:
      'A CDN tem servidores espalhados pelo mundo, perto de quem acessa. Quando um arquivo é pedido, a borda devolve a cópia que já tem; se não tem, busca na origem e guarda para os próximos. A cópia vale até expirar ou até alguém mandar apagar.',
    realWorld: [
      { name: 'Amazon CloudFront', url: 'https://aws.amazon.com/cloudfront/' },
      { name: 'Cloudflare CDN', url: 'https://www.cloudflare.com/application-services/products/cdn/' },
    ],
    simulated: 'O jogo usa uma fração fixa de acertos por tipo de requisição; não modela expiração, arquivos diferentes nem a distância até a borda.',
  },
  limiter: {
    whatIs: 'Recusa com 429, na hora e quase de graça, o que passa do limite: 10 req/s por cliente e, no total, 80% do que as peças atrás aguentam.',
    whenToUse: 'Na frente de quem pode ser afogado: quando um bot martela o site ou quando um pico passaria da capacidade dos servidores.',
    gains: ['Um pico vira 429 rápido em vez de servidor lotado: quem passa é atendido sem fila.', 'Segura um bot sozinho por $15/mês.'],
    costs: ['Cada 429 de usuário de verdade é alguém sem resposta e conta contra a disponibilidade.', 'Não cria capacidade: só escolhe quem fica de fora.'],
    mistakes: [
      'Usar o limite no lugar de servidores: no pico, metade dos usuários leva 429.',
      'Pôr o limite atrás dos servidores: aí eles já fizeram o trabalho.',
    ],
    howItWorks:
      'O rate limiter conta as requisições de cada cliente numa janela de tempo. Passou da cota, ele recusa na hora com o status Too Many Requests, sem chamar ninguém atrás. Um segundo limite, no total, recusa o excesso antes de os servidores lotarem.',
    realWorld: [
      { name: 'NGINX limit_req', url: 'https://nginx.org/en/docs/http/ngx_http_limit_req_module.html' },
      { name: 'Cloudflare Rate Limiting', url: 'https://developers.cloudflare.com/waf/rate-limiting-rules/' },
    ],
    simulated: 'O jogo aplica as cotas segundo a segundo; não modela algoritmos como token bucket nem janelas deslizantes.',
  },
  gateway: {
    whatIs: 'A porta única da API: autentica, limita por cliente e divide as chamadas entre servidores saudáveis. Aguenta 10.000 req/s e soma 5 ms.',
    whenToUse: 'Quando há clientes que abusam ou vários serviços atrás de um endereço só. Faz o papel do load balancer e do limite por cliente juntos.',
    gains: ['Um lugar só para autenticação, limites e regras de roteamento.', 'Bots e clientes abusivos param na porta, antes de gastar servidor.'],
    costs: ['$60/mês, três vezes o load balancer.', 'Mais um salto em toda chamada, e ele mesmo pode virar o gargalo.'],
    mistakes: [
      'Esperar que ele corte picos de usuários de verdade: o limite é por cliente, não no total.',
      'Pôr regra de negócio no gateway: ele fica lento e difícil de mudar.',
    ],
    howItWorks:
      'Toda chamada da API entra pelo gateway. Ele confere quem está chamando, aplica a cota daquele cliente e escolhe um servidor saudável para encaminhar. Regras de rota, versões e chaves de acesso ficam num lugar só.',
    realWorld: [
      { name: 'Amazon API Gateway', url: 'https://aws.amazon.com/api-gateway/' },
      { name: 'Kong Gateway', url: 'https://konghq.com/products/kong-gateway' },
    ],
    simulated: 'O jogo modela a cota por cliente e a divisão entre servidores; não modela autenticação, transformação de chamadas nem rotas por caminho.',
  },
  payment: {
    whatIs: 'API de outra empresa que cobra o cartão em cada pedido. Aguenta 600 req/s, leva 120 ms e cai às vezes. Com mais de 1,5× a capacidade, cai também.',
    whenToUse: 'Vem com a fase: todo pedido passa por ela. Você não escala nem conserta; só decide como chamá-la.',
    gains: ['Ninguém da loja precisa guardar dado de cartão.', 'O custo é por transação, fora do orçamento mensal.'],
    costs: ['Quando ela cai, nenhum pedido fecha.', 'É lenta: puxa o p99 de todo pedido para cima.'],
    mistakes: [
      'Tentar de novo sem backoff quando ela volta: a enxurrada derruba de novo.',
      'Achar que retry resolve uma queda inteira: tentar de novo um serviço fora só gasta carga.',
    ],
    howItWorks:
      'O servidor manda os dados do pedido para a API da empresa de pagamento, que fala com o banco do cartão e responde se aprovou. Você não controla a velocidade nem as quedas dela. O que dá para decidir é quanto esperar, quando tentar de novo e se a chamada pode sair do caminho do usuário.',
    realWorld: [
      { name: 'Stripe', url: 'https://docs.stripe.com/payments' },
      { name: 'Mercado Pago', url: 'https://www.mercadopago.com.br/developers/pt' },
    ],
    simulated: 'O jogo modela a capacidade, a lentidão e as quedas da API; não modela recusa de cartão, estorno nem a cobrança por transação.',
  },
  lb: {
    whatIs: 'Recebe o tráfego e divide entre até 16 servidores, igual ou pelo peso de cada um. Um health check tira da roda o servidor que cai.',
    whenToUse: 'Assim que um servidor não basta, ou quando a queda de um não pode derrubar o sistema.',
    gains: [
      'Permite escalar horizontalmente.',
      'Sobrevive à queda de um servidor sem perder tudo.',
      'Com pesos, manda só uma fatia do tráfego para uma versão nova: o canário.',
    ],
    costs: ['Mais uma peça e mais um salto: $20/mês e 1 ms.', 'Com um só balanceador, ele vira o novo ponto único de falha.'],
    mistakes: [
      'Pôr só um servidor atrás: não há para onde desviar.',
      'Contar com folga exata: se um cai, os outros herdam a carga dele.',
      'Pôr a versão nova em todos os servidores de uma vez: um bug atinge todo mundo.',
    ],
    howItWorks:
      'O load balancer recebe cada requisição e escolhe um servidor: em round robin, um de cada vez na ordem; por menos conexões, o mais livre; por hash, sempre o mesmo para a mesma chave. Com pesos, cada servidor recebe uma parte proporcional ao peso dele. De tempos em tempos ele faz um health check e tira da roda quem não responde.',
    realWorld: [
      { name: 'Elastic Load Balancing', url: 'https://aws.amazon.com/elasticloadbalancing/' },
      { name: 'HAProxy', url: 'https://www.haproxy.org/' },
    ],
    simulated:
      'O jogo modela os três jeitos de dividir, o peso de cada servidor e o health check; não modela conexões longas, sessões presas a um servidor nem TLS.',
  },
  server: {
    whatIs: 'Roda a aplicação. Aguenta 400 req/s, responde os estáticos e manda leituras e escritas para o cache ou o banco.',
    whenToUse: 'Sempre. A questão é quantos: some o tráfego que chega e deixe folga para o pico e para uma queda.',
    gains: ['Escala bem: mais servidores atrás de um balanceador somam capacidade.', 'É a peça mais barata de multiplicar.'],
    costs: ['$50/mês cada, e a conta cresce rápido.', 'Perto do limite a fila cresce e o p99 dispara antes de haver erro.'],
    mistakes: ['Rodar com utilização perto de 100% e chamar isso de eficiência.', 'Um servidor só: quando ele cai, nada responde.'],
    howItWorks:
      'O servidor roda o código da aplicação: recebe a requisição, faz o trabalho de CPU e chama o cache ou o banco quando precisa de dados. Cada requisição ocupa um pedaço da máquina enquanto dura. Quando chega mais do que ele dá conta, forma-se fila e a resposta demora.',
    realWorld: [
      { name: 'Amazon EC2', url: 'https://aws.amazon.com/ec2/' },
      { name: 'Node.js', url: 'https://nodejs.org/' },
    ],
    simulated:
      'O jogo trata o servidor como uma capacidade por segundo com fila; não modela memória, threads nem o custo de cada linha de código além dos desafios.',
  },
  cache: {
    whatIs: 'Memória rápida na frente do banco. Aqui 85% das leituras acertam e respondem em 1 ms; escritas e misses seguem para o banco.',
    whenToUse: 'Quando o banco sofre com leituras repetidas dos mesmos dados.',
    gains: ['Latência menor nas leituras.', 'Alivia o banco: só 15% das leituras chegam nele.'],
    costs: [
      'Dado desatualizado até a cópia ser invalidada.',
      'Invalidação é difícil de acertar.',
      'Cache frio depois de reiniciar: tudo vira miss. No jogo ele já começa quente.',
    ],
    mistakes: [
      'Esperar que o cache ajude escritas: elas sempre vão ao banco.',
      'Esquecer que um pico de leituras ainda manda 15% ao banco.',
      'Carregar tudo de uma vez com o mesmo TTL: as chaves vencem juntas e o banco leva o pico.',
    ],
    howItWorks:
      'O cache guarda pares de chave e valor na memória. Numa leitura, o servidor pergunta primeiro ao cache: se a chave está lá, é um acerto e a resposta volta sem tocar no banco; se não está, é um miss, ele busca no banco e guarda a cópia. Cada cópia vence pelo TTL, e quando a memória enche o cache apaga a menos usada (LRU). Um jitter sorteia um TTL um pouco diferente para cada chave, para elas não vencerem juntas.',
    realWorld: [
      { name: 'Redis', url: 'https://redis.io/docs/latest/' },
      { name: 'Memcached', url: 'https://memcached.org/' },
    ],
    simulated:
      'O jogo usa uma taxa de acerto por fase, o TTL e o jitter das chaves e um cache que já começa quente; não modela LRU, memória cheia nem invalidação.',
  },
  db: {
    whatIs: 'A fonte da verdade, onde leituras e escritas terminam. Aguenta 1.000 req/s e custa $120/mês.',
    whenToUse: 'Sempre que há dados. Proteja-o com cache e mande para ele só o que precisa chegar.',
    gains: ['Guarda o dado certo e durável.'],
    costs: ['A peça mais cara, e não escala horizontalmente como servidores.', 'Saturado, a latência sobe e as requisições caem para todo mundo.'],
    mistakes: ['Mandar todas as leituras direto para ele.', 'Tratá-lo como ilimitado: é o gargalo mais comum.'],
    howItWorks:
      'O banco guarda os dados em tabelas no disco e responde consultas em SQL. Cada escrita vai para um log antes de virar dado, para não se perder se a máquina cair. Índices deixam a leitura rápida, mas cada consulta ainda gasta CPU, disco e uma conexão.',
    realWorld: [
      { name: 'PostgreSQL', url: 'https://www.postgresql.org/' },
      { name: 'Amazon RDS', url: 'https://aws.amazon.com/rds/' },
    ],
    simulated:
      'O jogo trata o banco como uma capacidade por segundo que cai quando muito sobrecarregado; não modela índices, transações nem o tamanho dos dados.',
  },
  replica: {
    whatIs: 'Cópia do banco que só responde leituras: 1.000 req/s por $80/mês. O primário manda cada escrita para ela, e a cópia chega com atraso.',
    whenToUse: 'Quando as leituras passam do que um banco aguenta e o cache não basta. Ligue o banco a ela e mande as leituras para ela.',
    gains: ['Escala leitura mais barato que outro banco: o primário fica só com as escritas.', 'Cada réplica soma 1.000 leituras por segundo.'],
    costs: [
      'Quem edita o perfil pode ler a versão antiga logo depois: consistência eventual.',
      'A cópia atrasa mais quanto mais escritas chegam e quanto mais cheia ela está.',
    ],
    mistakes: [
      'Não ligar o banco à réplica: ela nunca recebe mudança e toda leitura sai velha.',
      'Lotar a réplica de leituras: sem fôlego para aplicar as escritas, o atraso de replicação dispara.',
    ],
    howItWorks:
      'O banco primário grava cada escrita no seu log e manda esse log para a réplica, que aplica as mesmas mudanças na cópia dela. As leituras podem ir para a réplica, e as escritas continuam no primário. Entre a escrita no primário e a mudança na réplica há um atraso.',
    realWorld: [
      { name: 'Réplicas no PostgreSQL', url: 'https://www.postgresql.org/docs/current/hot-standby.html' },
      { name: 'Amazon RDS Read Replicas', url: 'https://aws.amazon.com/rds/features/read-replicas/' },
    ],
    simulated: 'O jogo modela o atraso da cópia, que cresce com as escritas e com a réplica cheia; não modela promover a réplica a primário.',
  },
  shard: {
    whatIs: 'Uma partição do banco: guarda só uma fatia das chaves. Aguenta 1.000 req/s, $130/mês, 15 ms; cai acima de 2×. Lê e escreve.',
    whenToUse: 'Quando as escritas passam do que um banco aguenta: réplica só soma leitura. Ligue servidores, caches e workers a todas.',
    gains: ['Única forma de escalar escrita: cada partição soma 1.000 req/s.', 'Carga igual entre elas; se uma cai, só as chaves dela se perdem.'],
    costs: [
      'Consulta que cruza partições (scatter-gather, join) fica cara.',
      'Escolher a chave de partição é difícil, e mudar exige rebalancear.',
      'Chave quente cai inteira em uma partição: somar partições não a esfria.',
    ],
    mistakes: [
      'Somar partições contra chave quente: as outras ociosas, a sobrecarregada cai.',
      'Contar com failover: a partição que cai leva as chaves dela junto.',
    ],
    howItWorks:
      'Os dados são divididos pela chave de partição, como o id do cliente: cada partição guarda só uma faixa de chaves. Quem consulta calcula a partição a partir da chave e vai direto nela. Uma consulta sem a chave precisa perguntar a todas e juntar as respostas.',
    realWorld: [
      { name: 'Citus', url: 'https://www.citusdata.com/' },
      { name: 'Vitess', url: 'https://vitess.io/' },
    ],
    simulated:
      'O jogo divide as chaves em faixas iguais e manda a chave quente sempre para a mesma partição; não modela rebalancear nem consultas entre partições.',
  },
  queue: {
    whatIs: 'Guarda as escritas e responde ao usuário na hora; workers consomem depois, no ritmo deles. Cabem 20.000 mensagens, e acima disso ela recusa.',
    whenToUse: 'Quando picos de escrita passam do que o banco aguenta, mas a escrita pode terminar alguns segundos depois.',
    gains: [
      'Absorve picos sem dimensionar tudo para o pico.',
      'O usuário não espera o banco: a escrita responde em milissegundos.',
      'Com fila morta, a mensagem que sempre falha sai do caminho e o resto anda.',
    ],
    costs: ['A escrita aceita só aparece quando um worker processa: consistência eventual.', 'Mais uma peça para operar, $30/mês, e os workers à parte.'],
    mistakes: [
      'Poucos workers: o backlog nunca esvazia e o problema só foi adiado.',
      'Mandar leituras para a fila: quem lê precisa da resposta agora.',
      'Tentar de novo sem limite: uma mensagem envenenada volta para sempre e trava os workers.',
    ],
    howItWorks:
      'Quem produz põe uma mensagem na fila e segue em frente. Os workers pegam uma mensagem por vez, fazem o trabalho e confirmam; sem confirmação, a mensagem volta para a fila. Cada mensagem vai para um consumidor só. Depois de algumas tentativas que falharam, a fila morta guarda a mensagem para alguém investigar.',
    realWorld: [
      { name: 'Amazon SQS', url: 'https://aws.amazon.com/sqs/' },
      { name: 'RabbitMQ', url: 'https://www.rabbitmq.com/' },
    ],
    simulated:
      'O jogo modela o backlog, o limite de mensagens, as novas tentativas de uma mensagem que falha e a fila morta; não modela a ordem exata nem o tempo de visibilidade.',
  },
  worker: {
    whatIs: 'Processo que tira mensagens da fila e faz o trabalho, aqui gravar no banco. Processa 200 mensagens/s e custa $40/mês.',
    whenToUse: 'Atrás de uma fila. Some workers até que eles consumam, em média, mais do que chega.',
    gains: ['Escala horizontalmente: cada worker a mais esvazia a fila mais rápido.', 'Trabalha fora do caminho do usuário, sem pesar na latência.'],
    costs: ['Workers demais repassam o pico inteiro ao banco, e a fila deixa de proteger.', 'Escrita perdida depois da fila já foi confirmada ao usuário.'],
    mistakes: [
      'Esquecer de ligar o worker ao banco: as mensagens saem da fila e se perdem.',
      'Dimensionar pelo pico: basta vencer a média e ter fila para o resto.',
      'Gravar sem chave de idempotência: a fila entrega a mesma mensagem de novo e ela grava duas vezes.',
    ],
    howItWorks:
      'O worker é um processo que fica num laço: pega a próxima mensagem da fila ou o próximo evento do tópico, faz o trabalho e confirma. Ninguém espera por ele na hora da requisição. Para ir mais rápido, sobem mais workers lendo da mesma fila.',
    realWorld: [
      { name: 'BullMQ', url: 'https://docs.bullmq.io/' },
      { name: 'Celery', url: 'https://docs.celeryq.dev/' },
    ],
    simulated:
      'O jogo modela quantas mensagens por segundo cada worker grava no banco e quanto uma mensagem envenenada o segura; não modela falhas de rede no meio do trabalho.',
  },
  storage: {
    whatIs: 'Guarda arquivos grandes por nome, como vídeos e fotos: 5.000 req/s, 20 ms, $20/mês. Não faz consulta: só guarda e devolve o arquivo inteiro.',
    whenToUse: 'Quando arquivos pesados passam pelo servidor ou moram no banco. Ligue a CDN a ele: os trechos e os uploads vão direto, com URL assinada.',
    gains: [
      'O servidor só assina a URL: o upload de 500 MB não prende mais ninguém.',
      'É a origem da CDN: o que a borda não tem vem daqui, sem passar pelo servidor.',
    ],
    costs: ['Não responde buscas nem filtros: os dados do vídeo continuam no banco ou no índice.', 'Cada chamada leva uns 20 ms, mais que um disco local.'],
    mistakes: [
      'Guardar o vídeo no banco: cada upload vira uma escrita gigante.',
      'Deixar a CDN buscar os vídeos no servidor: na estreia, o pico de misses derruba a aplicação.',
    ],
    howItWorks:
      'O armazenamento de objetos guarda cada arquivo inteiro sob um nome, num balde. Você grava e lê por HTTP, e o servidor pode assinar uma URL temporária para o navegador subir ou baixar direto. Não dá para editar um pedaço: um arquivo novo substitui o antigo.',
    realWorld: [
      { name: 'Amazon S3', url: 'https://aws.amazon.com/s3/' },
      { name: 'Cloudflare R2', url: 'https://www.cloudflare.com/developer-platform/products/r2/' },
    ],
    simulated: 'O jogo modela as chamadas por segundo e o tempo de cada uma; não modela o tamanho dos arquivos nem o preço por GB guardado.',
  },
  files: {
    whatIs:
      'Uma pasta na rede (NFS; na AWS, o EFS) que vários servidores e funções montam ao mesmo tempo, como se fosse disco. 3.000 operações/s, 3 ms, $60/mês.',
    whenToUse: 'Quando várias máquinas usam os mesmos arquivos de verdade, como um modelo de IA de 2 GB. É o disco que uma função serverless não tem.',
    gains: [
      'Todo servidor e toda função veem os mesmos arquivos: nada some quando o balanceador troca de máquina.',
      'Lê só o pedaço que precisa, em milissegundos: nada de baixar o arquivo inteiro a cada chamada.',
    ],
    costs: [
      'Custa mais por GB que o armazenamento de objetos e aguenta menos operações por segundo.',
      'Fala NFS, não HTTP: a CDN e o navegador não buscam nada aqui.',
    ],
    mistakes: [
      'Servir vídeos ao público daqui: para isso, armazenamento de objetos com CDN.',
      'Gravar arquivos no disco de cada servidor: o próximo pedido cai em outra máquina e não acha.',
    ],
    howItWorks:
      'O sistema de arquivos em rede é uma pasta que mora num servidor próprio e que várias máquinas montam pela rede. Para o código, parece um disco comum: abrir, ler um trecho, gravar. Todas as máquinas veem os mesmos arquivos ao mesmo tempo.',
    realWorld: [
      { name: 'Amazon EFS', url: 'https://aws.amazon.com/efs/' },
      { name: 'Google Cloud Filestore', url: 'https://cloud.google.com/filestore' },
    ],
    simulated: 'O jogo modela as operações por segundo e o tempo de cada uma; não modela travas de arquivo nem o preço por GB guardado.',
  },
  function: {
    whatIs:
      'Código que a nuvem roda por requisição, como o Lambda: até 10.000 req/s sem você somar nada, 25 ms, $0,15 por milhão de requisições e zero parada.',
    whenToUse: 'Para tráfego em picos, com muito tempo parado entre eles. Com tráfego alto o mês todo, servidores fixos saem mais baratos.',
    gains: ['Não tem servidor para dimensionar: o pico cabe sem você somar máquinas.', 'Sem tráfego, a conta é zero.'],
    costs: [
      'Partida a frio: quem chega no começo de um pico espera 300 ms enquanto uma cópia nova sobe.',
      'Não guarda nada entre chamadas: o que precisa durar vai para o banco, e arquivos grandes para um sistema de arquivos em rede ou um armazenamento de objetos.',
      'Com tráfego alto e constante, pagar por requisição sai mais caro que servidores.',
    ],
    mistakes: [
      'Baixar um arquivo de gigabytes do armazenamento de objetos a cada chamada: monte um sistema de arquivos em rede.',
      'Usar função para um tráfego que nunca para de chegar.',
    ],
    howItWorks:
      'Você entrega só o código, e a nuvem sobe uma cópia dele quando chega uma requisição. Se chegam muitas ao mesmo tempo, ela sobe mais cópias; se ninguém chama, desliga todas. A primeira chamada de uma cópia nova espera ela subir: é a partida a frio.',
    realWorld: [
      { name: 'AWS Lambda', url: 'https://aws.amazon.com/lambda/' },
      { name: 'Cloudflare Workers', url: 'https://workers.cloudflare.com/' },
    ],
    simulated:
      'O jogo modela a partida a frio no começo dos picos e a cobrança por requisição; não modela memória, tempo máximo de execução nem limites de cópias da conta.',
  },
  topic: {
    whatIs: 'Pub/sub: recebe um evento e entrega uma cópia a cada assinante. 20.000 eventos/s, 3 ms, $35/mês. Responde a quem publicou na hora.',
    whenToUse: 'Quando um acontecimento dispara várias tarefas independentes: thumbnail, notificação, recomendação, busca. Cada uma assina o evento.',
    gains: [
      'Quem publica não espera nenhuma tarefa e não sabe quem assina: um serviço novo só assina.',
      'Uma tarefa lenta ou fora do ar não atrasa as outras.',
    ],
    costs: [
      'Cada assinante recebe todos os eventos: 5 assinantes fazem 5 vezes o trabalho de uma fila.',
      'As tarefas terminam depois da resposta: consistência eventual.',
    ],
    mistakes: [
      'Usar uma fila para várias tarefas: cada mensagem vai para um consumidor só.',
      'Publicar sem assinantes: o evento sai e ninguém faz nada com ele.',
    ],
    howItWorks:
      'Quem publica manda um evento ao tópico, e o tópico entrega uma cópia a cada assinante. Cada assinante tem a própria fila e consome no ritmo dele. Um serviço novo só precisa assinar: quem publica nem fica sabendo.',
    realWorld: [
      { name: 'Amazon SNS', url: 'https://aws.amazon.com/sns/' },
      { name: 'Google Cloud Pub/Sub', url: 'https://cloud.google.com/pubsub' },
    ],
    simulated: 'O jogo modela a cópia para cada assinante e o atraso de quem fica para trás; não modela filtros de evento nem reentrega.',
  },
  search: {
    whatIs: 'Índice de busca: responde buscas por texto sem varrer o banco. 1.000 req/s, 10 ms, $70/mês. Recebe os vídeos novos por evento.',
    whenToUse: 'Quando a busca por palavras pesa no banco. Ligue os servidores a ele e assine o índice no tópico dos vídeos publicados.',
    gains: ['Busca por palavra, relevância e filtros, sem tocar no banco.', 'Cada índice a mais soma 1.000 buscas por segundo.'],
    costs: [
      'Um vídeo novo só aparece depois de indexado, cerca de 1 s ou mais: consistência eventual.',
      'Cada índice aplica todos os eventos: lotado de buscas, ele fica para trás.',
    ],
    mistakes: ['Não assinar o tópico: o índice nunca fica sabendo dos vídeos novos.', 'Lotar um índice de buscas: sem fôlego para indexar, o atraso dispara.'],
    howItWorks:
      'O índice de busca quebra cada texto em palavras e guarda, para cada palavra, a lista dos documentos onde ela aparece: o índice invertido. Uma busca junta as listas das palavras pedidas e ordena por relevância. Um documento novo só aparece depois de entrar no índice.',
    realWorld: [
      { name: 'Elasticsearch', url: 'https://www.elastic.co/elasticsearch' },
      { name: 'OpenSearch', url: 'https://opensearch.org/' },
    ],
    simulated: 'O jogo modela a capacidade de buscas e o atraso de indexação; não modela relevância, idiomas nem o tamanho do índice.',
  },
}

export interface GlossaryEntry {
  id: string
  term: string
  /** Forms that link to this entry when found in a text, besides `term`. */
  forms?: string[]
  definition: string
}

export const GLOSSARY: GlossaryEntry[] = [
  {
    id: 'req-s',
    term: 'req/s',
    definition: 'Requisições por segundo. Mede o tráfego que chega e a capacidade de cada peça.',
  },
  {
    id: 'throughput',
    term: 'throughput',
    definition: 'Quantas requisições o sistema completa por segundo. Acima da capacidade, o excedente é perdido.',
  },
  {
    id: 'latencia',
    term: 'latência',
    definition: 'Tempo entre pedir e receber a resposta. Soma o tempo de cada peça no caminho.',
  },
  {
    id: 'p99',
    term: 'p99',
    definition:
      '99% das requisições respondem em até esse tempo. Mostra o pior caso comum, que a média esconde. Os medidores mostram o p99 de um segundo; a folha de metas, o da rodada inteira.',
  },
  {
    id: 'percentil',
    term: 'percentil',
    forms: ['percentis', 'p50', 'p95'],
    definition:
      'Ordene os tempos de resposta do mais rápido ao mais lento: o p50 é o do meio (metade responde mais rápido), o p95 deixa 5% mais lentos acima dele. A média esconde a cauda; o p99 mostra os poucos lentos, que são quem desiste.',
  },
  {
    id: 'disponibilidade',
    term: 'disponibilidade',
    definition: 'Fração das requisições respondidas com sucesso. 99,9% ainda perde uma em cada mil.',
  },
  {
    id: 'utilizacao',
    term: 'utilização',
    definition: 'Carga dividida pela capacidade. Perto de 100%, a fila e a latência crescem muito mais rápido que a carga.',
  },
  {
    id: 'escalar-horizontalmente',
    term: 'escalar horizontalmente',
    definition: 'Somar capacidade com mais cópias da mesma peça, em vez de trocar por uma maior.',
  },
  {
    id: 'sem-estado',
    term: 'sem estado',
    forms: ['stateless'],
    definition:
      'Servidor que não guarda nada entre uma requisição e outra. O que precisa durar fica no banco, e por isso qualquer cópia atende qualquer pessoa.',
  },
  {
    id: 'ponto-unico',
    term: 'ponto único de falha',
    definition: 'Peça que, se cair, derruba o sistema inteiro porque não há outra fazendo o mesmo papel.',
  },
  {
    id: 'redundancia',
    term: 'redundância',
    forms: ['redundante', 'redundantes'],
    definition: 'Mais de uma peça fazendo o mesmo papel, para que a queda de uma não derrube o serviço.',
  },
  {
    id: 'folga',
    term: 'folga',
    forms: ['folga de capacidade'],
    definition:
      'Capacidade além da carga esperada: um bom ponto de partida é deixar cerca de 30% livre, ou seja, contar cada servidor com 70% da capacidade (400 req/s viram 280). Cobre o pico e a queda de uma peça: com N servidores no limite, quando um cai os outros transbordam.',
  },
  {
    id: 'health-check',
    term: 'health check',
    definition: 'Teste periódico que o balanceador faz em cada servidor. Quem falha deixa de receber tráfego.',
  },
  {
    id: 'backpressure',
    term: 'backpressure',
    definition: 'Uma peça sobrecarregada avisa quem manda tráfego para desacelerar, em vez de aceitar e falhar. No jogo não há: o excedente é descartado.',
  },
  {
    id: 'miss',
    term: 'miss',
    forms: ['misses'],
    definition: 'Leitura que não está no cache e precisa ir ao banco.',
  },
  {
    id: 'cache-frio',
    term: 'cache frio',
    definition: 'Cache vazio, como depois de reiniciar. Até se encher de novo, quase toda leitura vai ao banco.',
  },
  {
    id: 'invalidacao',
    term: 'invalidação',
    forms: ['invalidada', 'invalidar'],
    definition: 'Apagar ou trocar a cópia no cache quando o dado original muda.',
  },
  {
    id: 'estaticos',
    term: 'estáticos',
    forms: ['estático', 'arquivos estáticos'],
    definition: 'Arquivos iguais para todo mundo, como imagens, CSS e scripts. Não precisam do banco.',
  },
  {
    id: 'borda',
    term: 'borda',
    definition: 'Servidores da CDN espalhados perto das pessoas, longe da origem.',
  },
  {
    id: 'backlog',
    term: 'backlog',
    definition: 'O que está esperando na fila para ser processado. Cresce quando chega mais do que os workers consomem.',
  },
  {
    id: 'consistencia-eventual',
    term: 'consistência eventual',
    definition: 'O dado fica certo em todo lugar depois de um tempo, não na hora. Até lá, alguém pode ver a versão antiga.',
  },
  {
    id: 'atraso-replicacao',
    term: 'atraso de replicação',
    definition: 'Tempo entre a escrita no primário e ela aparecer na réplica. Cresce com o volume de escritas e com a réplica sobrecarregada.',
  },
  {
    id: 'leitura-desatualizada',
    term: 'leitura desatualizada',
    forms: ['leituras desatualizadas'],
    definition: 'Leitura que devolve a versão antiga de um dado que já mudou no primário, por causa do atraso de replicação.',
  },
  {
    id: 'primario',
    term: 'primário',
    definition: 'O banco que recebe as escritas e as repassa às réplicas.',
  },
  {
    id: 'particao',
    term: 'partição',
    forms: ['partições', 'sharding', 'shard', 'shards'],
    definition:
      'Fatia do banco com parte das chaves, em uma máquina própria. Divide leituras e escritas entre várias, ao contrário da réplica, que só soma leitura.',
  },
  {
    id: 'chave-particao',
    term: 'chave de partição',
    definition: 'O campo que decide em qual partição cada dado fica. Uma boa chave espalha a carga por igual; uma ruim concentra tudo em uma só.',
  },
  {
    id: 'chave-quente',
    term: 'chave quente',
    forms: ['chaves quentes', 'hot key'],
    definition: 'Chave que recebe uma fatia enorme do tráfego, como um produto viral. Cai inteira em uma partição, e acrescentar partições não a esfria.',
  },
  {
    id: 'scatter-gather',
    term: 'scatter-gather',
    definition: 'Consulta que pergunta a todas as partições e junta as respostas. Fica mais lenta e cara a cada partição.',
  },
  {
    id: 'assincrono',
    term: 'assíncrono',
    forms: ['assíncrona', 'processamento assíncrono'],
    definition: 'Trabalho feito depois, fora do caminho da resposta. O usuário recebe o "ok" antes de terminar.',
  },
  {
    id: 'retry',
    term: 'retry',
    forms: ['retries', 'tentativas extras', 'tentativa extra'],
    definition: 'Chamar de novo depois de uma falha. Resolve falhas passageiras, mas cada tentativa é mais carga no destino.',
  },
  {
    id: 'backoff',
    term: 'backoff',
    forms: ['backoff exponencial'],
    definition: 'Esperar cada vez mais entre tentativas, com um sorteio (jitter) para que os clientes não voltem todos juntos.',
  },
  {
    id: 'jitter',
    term: 'jitter',
    definition:
      'Um sorteio somado a um tempo, como a espera entre tentativas ou o TTL de cada chave do cache, para que as coisas não aconteçam todas no mesmo instante.',
  },
  {
    id: 'avalanche-de-cache',
    term: 'avalanche de cache',
    forms: ['cache stampede', 'vencem juntas'],
    definition:
      'Muitas chaves do cache vencem no mesmo segundo, e todas as leituras vão ao banco de uma vez. O banco, que aguentava as faltas de sempre, recebe o pico inteiro e pode cair.',
  },
  {
    id: 'circuit-breaker',
    term: 'circuit breaker',
    forms: ['breaker'],
    definition: 'Disjuntor da ligação: depois de muitas falhas para de chamar o destino por um tempo, falha na hora e depois testa com pouco tráfego.',
  },
  {
    id: 'tempestade-retries',
    term: 'tempestade de retries',
    definition: 'Quando tentativas extras sobrecarregam um destino lento, que falha mais, gera mais tentativas e acaba caindo.',
  },
  {
    id: 'http-429',
    term: '429',
    forms: ['HTTP 429'],
    definition: 'Resposta "muitas requisições": o servidor recusa na hora em vez de tentar e cair. Rápida e barata, mas o usuário fica sem resposta.',
  },
  {
    id: 'rate-limit',
    term: 'rate limit',
    forms: ['limite de taxa', 'limite por cliente'],
    definition: 'Teto de requisições por segundo, por cliente ou no total. O que passa do teto leva 429.',
  },
  {
    id: 'bot',
    term: 'bot',
    forms: ['bots', 'scraper'],
    definition: 'Programa que faz requisições sozinho, muitas vezes rápido demais. Gasta capacidade de quem atende pessoas.',
  },
  {
    id: 'dns',
    term: 'DNS',
    definition:
      'Traduz o nome do site para o endereço de uma peça: é o primeiro passo de toda requisição. O comum aponta para um lugar só; o DNS geográfico responde a cada pessoa com a peça viva mais perto dela.',
  },
  {
    id: 'ttl',
    term: 'TTL',
    forms: ['time to live'],
    definition:
      'Quanto tempo uma cópia guardada vale. A resposta do DNS fica no celular de quem perguntou, a chave fica no cache; enquanto não vence, ninguém pergunta de novo, mesmo que o endereço tenha caído ou o dado tenha mudado.',
  },
  {
    id: 'lru',
    term: 'LRU',
    forms: ['least recently used'],
    definition: 'Least recently used, a menos usada recentemente: quando a memória do cache enche, ele apaga a chave lida há mais tempo para caber a nova.',
  },
  {
    id: 'serverless',
    term: 'serverless',
    forms: ['Lambda', 'função serverless', 'funções serverless'],
    definition:
      'Jeito de rodar código sem cuidar de servidor: a nuvem sobe uma cópia da função por requisição e cobra por chamada. Escala sozinha, mas cada cópia nova demora a subir e nada fica no disco dela.',
  },
  {
    id: 'partida-a-frio',
    term: 'partida a frio',
    forms: ['cold start'],
    definition:
      'O tempo que uma função serverless leva para subir uma cópia nova. Quem chega no começo de um pico espera por ela; quem vem depois pega a cópia já quente.',
  },
  {
    id: 'nfs',
    term: 'NFS',
    forms: ['EFS', 'sistema de arquivos em rede'],
    definition:
      'Protocolo para montar a pasta de outra máquina pela rede como se fosse local. O EFS da AWS é um NFS pronto: vários servidores e funções leem e gravam os mesmos arquivos.',
  },
  {
    id: 'armazenamento-de-objetos',
    term: 'armazenamento de objetos',
    forms: ['S3', 'blob store'],
    definition:
      'Guarda arquivos inteiros por nome e entrega por HTTP, como o S3 da AWS. Barato e quase sem limite, a CDN busca nele, mas não é uma pasta: não dá para abrir só um pedaço nem editar no lugar.',
  },
  {
    id: 'regiao',
    term: 'região',
    forms: ['regiões'],
    definition: 'Lugar do mundo onde ficam os datacenters: São Paulo, Virgínia, Frankfurt. Cada peça roda em uma região.',
  },
  {
    id: 'latencia-entre-regioes',
    term: 'latência entre regiões',
    forms: ['round trip', 'RTT'],
    definition:
      'Ida e volta entre duas regiões: São Paulo–Virgínia 120 ms, São Paulo–Frankfurt 200 ms, Virgínia–Frankfurt 90 ms. Cada chamada que cruza paga isso.',
  },
  {
    id: 'incidente',
    term: 'incidente',
    forms: ['incidentes'],
    definition:
      'Quando o sistema sai do normal (lento, com erros, fora do ar) e alguém de plantão precisa resolver. Começa por um alerta, que mostra o sintoma e não a causa.',
  },
  {
    id: 'causa-raiz',
    term: 'causa raiz',
    forms: ['causa-raiz'],
    definition:
      'O que de fato provocou o incidente, por trás dos sintomas. Um p99 alto é sintoma; uma réplica fora do ar, que joga as leituras numa só, é a causa raiz.',
  },
  {
    id: 'consumidor-idempotente',
    term: 'consumidor idempotente',
    forms: ['consumidores idempotentes'],
    definition:
      'Consumidor de fila que reconhece uma mensagem já processada, pelo id dela, e não repete o efeito. Toda fila pode entregar a mesma mensagem mais de uma vez.',
  },
  {
    id: 'mensagem-envenenada',
    term: 'mensagem envenenada',
    forms: ['mensagens envenenadas', 'poison message', 'envenenada', 'envenenadas'],
    definition:
      'Mensagem que sempre falha no consumidor, como um pedido malformado. Com novas tentativas sem limite, ela volta para a fila para sempre e prende os workers.',
  },
  {
    id: 'fila-morta',
    term: 'fila morta',
    forms: ['DLQ', 'dead-letter queue'],
    definition:
      'Fila à parte para onde vai a mensagem que falhou um número máximo de vezes. Ela sai do caminho das outras e fica guardada até alguém corrigir o defeito e reprocessá-la.',
  },
  {
    id: 'canario',
    term: 'canário',
    forms: ['canary', 'deploy canário'],
    definition:
      'Subir uma versão nova para uma fatia pequena do tráfego antes de todo mundo. Se ela tiver um bug, só essa fatia sente, e dá tempo de voltar atrás.',
  },
  {
    id: 'rollback',
    term: 'rollback',
    definition: 'Voltar para a versão anterior quando a nova dá problema. Com pesos no balanceador, basta zerar o peso dos servidores da versão nova.',
  },
  {
    id: 'idempotencia',
    term: 'idempotência',
    forms: ['chave de idempotência', 'idempotente'],
    definition:
      'Repetir a chamada dá o mesmo resultado que fazer uma vez. Se a resposta de uma escrita se perde, o retry a executa de novo e a transferência sai duas vezes; com a chave de idempotência o destino reconhece a repetição e executa uma só.',
  },
  {
    id: 'falha-transitoria',
    term: 'falha transitória',
    forms: ['falhas transitórias', 'falha passageira', 'falhas passageiras'],
    definition:
      'Erro que some sozinho na chamada seguinte, como um soluço do parceiro, sem relação com a carga. Retry ajuda; já numa sobrecarga, mais tentativas só pioram.',
  },
  {
    id: 'consistencia-forte',
    term: 'consistência forte',
    definition:
      'Toda leitura vê a última escrita, porque lê do primário. Fora da região dele cada leitura paga a viagem; a réplica é rápida, mas eventual, e entre regiões atrasa meia ida e volta a mais.',
  },
  {
    id: 'cap',
    term: 'teorema CAP',
    forms: ['CAP'],
    definition:
      'Com a rede partida entre regiões, ou você responde (talvez com dado velho, ou aceitando escritas que divergem) ou recusa para manter a consistência. Com um só primário, as escritas param quando a região dele cai; mover o primário é essa escolha.',
  },
  {
    id: 'failover',
    term: 'failover',
    definition: 'Troca automática para a cópia que está viva quando a principal cai. Entre regiões, quem desvia é o DNS.',
  },
  {
    id: 'ativo-passivo',
    term: 'ativo-passivo',
    forms: ['ativo-ativo'],
    definition:
      'Ativo-passivo: uma região atende e a outra espera. Ativo-ativo: as duas atendem. Ganha disponibilidade e latência local, mas custa o dobro e replica dados entre regiões; com um primário, escritas ainda cruzam até ele e param se a região cair.',
  },
  {
    id: 'rest',
    term: 'REST',
    definition:
      'Estilo de API com uma URL por recurso (GET /produtos/42) e os verbos do HTTP. Simples e fácil de depurar; como cada leitura é um GET, a CDN pode guardar a resposta. Pode exigir várias idas e voltas para montar uma tela.',
  },
  {
    id: 'graphql',
    term: 'GraphQL',
    definition:
      'A tela pede numa consulta só os campos de que precisa, e uma ida e volta traz tudo. Reduz requisições, mas vai tudo num único POST: a CDN não guarda as leituras, e uma consulta pesada pode custar caro no servidor.',
  },
  {
    id: 'grpc',
    term: 'gRPC',
    definition:
      'Chamadas binárias sobre HTTP/2, com conexão aberta e contrato tipado. Mais rápido entre serviços internos, mas o navegador não fala gRPC: não serve a ligação que sai dos usuários.',
  },
  {
    id: 'n-mais-um',
    term: 'N+1',
    forms: ['consulta N+1'],
    definition:
      'Uma consulta para a lista e mais uma para cada item dela, num laço. Com 20 itens são 21 idas ao banco por requisição. Trazer tudo de uma vez (WHERE id IN) ou com um JOIN troca as 20 por 1; cachear cada item mantém o laço.',
  },
  {
    id: 'injecao-dependencia',
    term: 'injeção de dependência',
    forms: ['dependência'],
    definition:
      'O serviço recebe de fora o que usa (a conexão do banco, o cache) em vez de criar por dentro. Quem monta a aplicação decide quem está do outro lado, e dá para pôr uma réplica ou um cache sem mexer no serviço. Um singleton global ou um if dentro do método continuam escondendo a escolha.',
  },
  {
    id: 'repository',
    term: 'Repository',
    forms: ['repositório'],
    definition:
      'Padrão de projeto: todo acesso a um tipo de dado passa por uma classe só, e o resto do código pede "a conta 42" em vez de montar SQL. Como só o repositório sabe onde os dados moram, dá para particionar o banco ou trocar de onde lê sem mexer no serviço.',
  },
  {
    id: 'adapter',
    term: 'Adapter',
    forms: ['adaptador'],
    definition:
      'Padrão de projeto: uma interface comum na frente de uma biblioteca ou serviço, para dar para trocar um pelo outro. Troca o driver do banco, mas não muda as consultas: se o SQL está espalhado, ele continua espalhado.',
  },
  {
    id: 'strategy',
    term: 'Strategy',
    forms: ['estratégia'],
    definition:
      'Padrão de projeto: o algoritmo vira uma interface e o código recebe a escolhida, em vez de ter um if para cada caso. Dá para trocar round robin por menos conexões sem mexer no balanceador.',
  },
  {
    id: 'menos-conexoes',
    term: 'menos conexões',
    forms: ['least connections'],
    definition:
      'Jeito de o load balancer dividir: manda cada requisição ao servidor menos ocupado para o que ele aguenta. Uma máquina com metade da capacidade recebe metade da carga, ao contrário do round robin, que dá a mesma parte a todos.',
  },
  {
    id: 'hash-consistente',
    term: 'hash consistente',
    definition:
      'Jeito de dividir em que a mesma chave vai sempre ao mesmo servidor. Se um servidor cai, só as chaves dele mudam de lugar, e isso permite um cache local em cada servidor.',
  },
  {
    id: 'paginacao',
    term: 'paginação',
    forms: ['paginar'],
    definition:
      'Devolver a lista em páginas pequenas (LIMIT, com um cursor para a próxima) em vez de tudo de uma vez. O banco lê menos, o servidor monta um JSON menor e a tela mostra o mesmo. Comprimir ou cachear a lista inteira não tira o custo de montá-la.',
  },
  {
    id: 'pub-sub',
    term: 'pub/sub',
    forms: ['publish/subscribe', 'assinante', 'assinantes'],
    definition:
      'Quem publica manda um evento a um tópico, e cada assinante recebe a sua cópia. Diferente da fila, onde cada mensagem vai a um consumidor só: no pub/sub, cinco assinantes fazem cinco tarefas com o mesmo evento.',
  },
  {
    id: 'evento',
    term: 'evento',
    forms: ['eventos'],
    definition: 'Aviso de que algo aconteceu ("vídeo publicado"), sem dizer o que fazer com ele. Quem se interessa assina e decide.',
  },
  {
    id: 'observer',
    term: 'Observer',
    forms: ['observador'],
    definition:
      'Padrão de projeto: quem muda de estado avisa os interessados por um evento, em vez de chamar cada um. Quem publica não conhece os assinantes, então dá para somar uma tarefa sem mexer nele.',
  },
  {
    id: 'url-assinada',
    term: 'URL assinada',
    forms: ['URLs assinadas', 'presigned URL'],
    definition:
      'Endereço temporário que o servidor gera para o app enviar ou baixar um arquivo direto do armazenamento de objetos. O servidor autoriza, mas os bytes não passam por ele.',
  },
  {
    id: 'origem',
    term: 'origem',
    definition: 'De onde a CDN busca o que ainda não tem na borda. Se a origem é o servidor, cada miss pesa nele; numa estreia, os misses chegam todos juntos.',
  },
  {
    id: 'indice',
    term: 'índice',
    forms: ['índices'],
    definition:
      'Estrutura que leva o banco direto às linhas de uma chave, já ordenadas, em vez de varrer a tabela inteira. Acelera a leitura, e cada escrita fica um pouco mais cara porque também atualiza o índice. LIMIT sozinho não ajuda: sem índice ele ainda acha e ordena tudo.',
  },
  {
    id: 'condicao-de-corrida',
    term: 'condição de corrida',
    forms: ['condições de corrida'],
    definition:
      'Quando o resultado depende de quem chega primeiro: duas requisições leem o mesmo saldo antes de qualquer uma gravar, e as duas passam. Resolve-se deixando o banco conferir e gravar num passo só (UPDATE ... WHERE saldo >= valor, UNIQUE, ON CONFLICT) ou travando a linha numa transação (SELECT ... FOR UPDATE).',
  },
]

export type Segment = string | { text: string; entry: GlossaryEntry }

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')

const FORMS = GLOSSARY.flatMap((entry) => [entry.term, ...(entry.forms ?? [])].map((form) => ({ form, entry })))
  // Longest first, so "arquivos estáticos" wins over "estáticos".
  .sort((a, b) => b.form.length - a.form.length)
const byForm = new Map(FORMS.map((f) => [f.form.toLowerCase(), f.entry]))
// Letters and digits around a match mean it is part of a longer word.
const TERM_RE = new RegExp(`(?<![\\p{L}\\p{N}])(${FORMS.map((f) => escape(f.form)).join('|')})(?![\\p{L}\\p{N}])`, 'giu')

/**
 * Splits `text` into plain strings and glossary terms. Only the first occurrence
 * of each entry is marked; ids already in `seen` are skipped and new ones added,
 * so a whole panel can link each term once.
 */
export function splitTerms(text: string, seen: Set<string> = new Set()): Segment[] {
  const out: Segment[] = []
  let last = 0
  for (const m of text.matchAll(TERM_RE)) {
    const entry = byForm.get(m[0].toLowerCase())
    if (!entry || seen.has(entry.id)) continue
    seen.add(entry.id)
    if (m.index > last) out.push(text.slice(last, m.index))
    out.push({ text: m[0], entry })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}
