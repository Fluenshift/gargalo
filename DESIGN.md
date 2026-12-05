# gargalo — Design

> Centro de distribuição. Requisição é pacote, ligação é esteira, e o gargalo é onde os pacotes empilham.

Direção escolhida na #183 (proposta B, com a faixa de progresso da A desenhada no idioma da B). O jogo é um galpão: piso de concreto claro (`--floor`), etiquetas de papel (`--paper`) com borda de tinta, e a barra do topo escura com a **faixa de risco** amarela e preta embaixo. O amarelo de segurança (`--accent`) marca duas coisas só: a ação primária da tela e onde o jogador está. Cada empresa da carreira tem uma **cor de linha**; a carga das peças tem as suas três cores de estado. Títulos em Barlow Condensed 700, texto em Barlow, números e código em JetBrains Mono. Cantos quase retos (3px), como etiqueta e caixa; o que flutua sobre o piso (peças, painel, popovers) tem uma sombra curta, o resto não.

Os tokens vivem no topo de `src/App.css`: `:root` guarda tipo, espaço, forma e camadas; `:root, [data-theme='light']` guarda a paleta clara; `[data-theme='dark']` (e o mesmo bloco dentro de `@media (prefers-color-scheme: dark)`) guarda a escura. Nenhuma cor, tamanho de fonte, espaço, raio, sombra ou camada fica solta no CSS ou nos `.tsx`; ficam de fora só `0`, linhas de 1px, porcentagens e a geometria própria de um componente (largura do sparkline, listras da faixa de risco, breakpoints). Este arquivo explica **quando** usar cada um. A página interna `/design` (ou `?design`) mostra todos os tokens e componentes nos dois temas.

## Cor

Cada cor tem um significado, e só um:

| Família | Significa | Tokens |
|---|---|---|
| Neutros frios | Piso, papel, texto, bordas | `--floor`, `--paper`, `--sunk`, `--wash`, `--ink`, `--ink-soft`, `--line` |
| Amarelo de segurança | A ação primária da tela e onde o jogador está | `--accent` |
| Barra do topo | A faixa escura de cima, nos dois temas | `--bar`, `--on-bar`, `--on-bar-soft` |
| Cor de linha | Qual empresa (identidade) | `--company-*`, lida por `--company` |
| Verde / âmbar / vermelho | Estado de carga | `--ok`, `--warm`, `--hot` e preenchimentos |
| Código | Partes do código na Oficina | `--code-*` |

| Token | Claro | Escuro | Uso |
|---|---|---|---|
| `--floor` | `#eef0f2` | `#101214` | O piso: fundo do app, do canvas e das páginas. |
| `--paper` | `#fbfaf6` | `#1a1d21` | Papel de etiqueta: cartões, painéis, peças, campos. Nunca branco puro. |
| `--sunk` | `#e6e9ec` | `#24282d` | Hover e linha pressionada; linha atual do editor. |
| `--wash` | `#e1e4e8` | `#202429` | O briefing quando não há empresa (desafio do dia, modo livre). Com empresa, o briefing usa `--company-wash`. |
| `--ink` | `#121417` | `#eef0f2` | Texto principal, borda das etiquetas, superfícies invertidas (peça Usuários, fase atual, toasts, menu). |
| `--ink-soft` | `#4a5058` | `#a3a9b2` | Texto secundário, ligações entre peças, comentários e pontuação no código. |
| `--line` | `#c3c9cf` | `#353b43` | Divisórias de 1px. |
| `--grid` | `#dde1e5` | `#1d2024` | Grade do piso no canvas. |
| `--track` | `#c3c9cf` | `#353b43` | Parte vazia da barra de carga. |
| `--accent` | `#ffc800` | `#ffc800` | Amarelo: a **única** ação primária por tela (Rodar simulação, Enviar), onde o jogador está (destino aberto na barra, passo atual) e a faixa de risco. Sempre com texto `--on-accent` e borda de tinta; nunca como traço fino sobre papel claro, onde não tem contraste. |
| `--accent-hover` | `#ffd633` | `#ffd633` | Hover da ação primária. |
| `--on-accent` | `#121417` | `#121417` | Texto e borda sobre o amarelo. |
| `--select` | `#121417` | `#ffc800` | Peça ou ligação selecionada no canvas. |
| `--focus` | `#121417` | `#eef0f2` | Anel de foco do teclado (amarelo dentro da barra do topo). |
| `--on-ink` | `#fbfaf6` | `#121417` | Texto, bordas e foco sobre superfície invertida. |
| `--on-ink-soft` | `#c3c9cf` | `#4a5058` | Texto secundário sobre superfície invertida. |
| `--bar` | `#121417` | `#08090a` | Fundo da barra do topo. |
| `--on-bar` / `--on-bar-soft` | `#ffffff` / `#b8bec6` | iguais | Texto da barra: destino aberto e logo / os outros destinos e a patente. |

Camadas translúcidas (também por tema): `--backdrop` atrás do modal, `--veil` na lixeira ociosa, `--hatch` nas listras de uma região fora do ar e `--glow-1..3` na mancha desfocada do mapa da carreira (cobalto, magenta e petróleo bem fracos; decoração, sem informação).

### Cor de linha: a empresa

Como num mapa de metrô, cada empresa tem uma linha. A cor diz **onde você está na carreira**, nunca estado.

| Empresa | Token | Claro | Escuro |
|---|---|---|---|
| Startup | `--company-startup` | `#2747d8` cobalto | `#7d95ff` |
| E-commerce | `--company-ecommerce` | `#b8265f` magenta | `#ff6fa8` |
| Fintech global | `--company-fintech` | `#0a6a73` petróleo | `#3cc4c9` |
| Streaming de vídeo | `--company-streaming` | `#6c3ad1` violeta | `#a98bff` |

**Como usar (o gancho):** ponha `data-company={company.id}` (o `id` de `COMPANIES` em `src/career.ts`) num contêiner. Dentro dele valem:

- `--company`: a cor de linha. Passa AA como texto sobre `--paper` e `--sunk`, então serve para eyebrow, nome da empresa, faixa e borda de destaque.
- `--company-wash`: `--company` a 12% sobre `--paper` (`color-mix`). Fundo de cartão; `--ink` e `--ink-soft` passam AA sobre ele.

Use sempre com fallback, para a tela continuar certa sem empresa: `color: var(--company, var(--ink-soft))`, `background: var(--company-wash, var(--wash))`. Hoje aparece em:

- **Fase** (`.app[data-company]`, vindo de `Play.company`): eyebrow `.phase__where` na cor de linha, com a faixa de linha (24 × 4px) antes dele; briefing com fundo `--company-wash`.
- **Mapa da carreira** (`.company[data-company]`): cabeçalho do cartão em `--company-wash`, nome da empresa em `--company`, passo atual com a borda de 4px em `--company`.

### Cor de carga

Estado de carga tem as suas cores, e elas não se misturam com as de empresa nem com o amarelo (verde, âmbar alaranjado e vermelho; nenhuma empresa usa esses tons, e o preenchimento âmbar puxa para o laranja para não ser lido como a ação primária). Os preenchimentos pintam as peças; as tintas carregam texto e barras.

| Estado | Preenchimento claro | Tinta clara | Preenchimento escuro | Tinta escura |
|---|---|---|---|---|
| ok | `--ok-wash` `#b2f2bb` | `--ok` `#1f6e47` | `#1c5a4a` | `#86e6b0` |
| perto do limite | `--warm-wash` `#ffd8a8` | `--warm` `#8a5a00` | `#5c4a17` | `#f3cc72` |
| sobrecarregada ou fora do ar | `--hot-wash` `#ffc9c9` | `--hot` `#c92a2a` | `#7a2c22` | `#ffa285` |

No claro, os pastéis não passam no contraste AA sobre o papel, por isso texto e barra usam as tintas escuras. No escuro é o inverso: os preenchimentos ficam escuros para a tinta clara continuar legível dentro da peça, e as tintas ficam claras para ler sobre o escuro.

Se uma dessas cores aparece numa peça, ela diz quanto a peça está carregada. Não use para enfeite nem para empresa.

### Código colorido (Oficina)

Dentro do editor da Oficina e no bloco da solução de referência, o código tem realce de sintaxe com a mesma família de cores. É a única outra exceção.

| Parte | Classe e token | Claro | Escuro |
|---|---|---|---|
| Palavra-chave | `.tok-keyword` `--code-keyword` | `#6c3ad1` | `#a98bff` |
| Texto (string) | `.tok-string` `--code-string` | `#0a6a73` | `#3cc4c9` |
| Número, booleano, null | `.tok-number` `--code-number` | `#b8265f` | `#ff6fa8` |
| Tipo, classe | `.tok-type` `--code-type` | `#2747d8` | `#7d95ff` |
| Função (chamada ou definida) | `.tok-function` `--code-function` | `#8a5a00` | `#e5b85c` |
| Comentário | `.tok-comment` | `--ink-soft` itálico | `--ink-soft` itálico |
| Operador, pontuação | `.tok-punctuation` | `--ink-soft` | `--ink-soft` |

O resto (variáveis, propriedades) fica em `--ink`. As classes saem de um `tagHighlighter` em `src/oficina/editor.ts`, usado pelo editor (dos exercícios e dos projetos) (`syntaxHighlighting`) e pelo bloco estático (`highlightCode`), então os dois pintam igual e trocam de tema sozinhos.

## Modo escuro: turno da noite

O escuro é o galpão de noite: piso `#101214`, papel `#1a1d21`, hover `#24282d`, linhas `#353b43`, tinta `#eef0f2`. O amarelo não muda (é o mesmo colete de segurança nos dois turnos), a barra do topo fica ainda mais escura que o piso, e as cores de linha e de código viram versões claras para ler sobre o escuro. A seleção no canvas passa a ser amarela, que no escuro tem contraste de sobra.

- Segue `prefers-color-scheme` por padrão.
- O seletor Claro / Escuro / Sistema (na barra do topo; no celular, dentro do Menu) grava `gargalo:theme` no `localStorage` e põe `data-theme` no `<html>`. "Sistema" apaga a chave.
- `public/theme.js` roda antes da primeira pintura e aplica o tema salvo, então não pisca. É um arquivo e não um script inline porque a CSP proíbe scripts inline.
- `color-scheme` acompanha o tema, então barras de rolagem, `select` e controles nativos também escurecem. A cor da barra do navegador (`theme-color`) é a `--bar` do tema, para emendar na barra do topo.
- `data-theme` em qualquer outro elemento fixa um tema só naquele trecho (é o que a `/design` usa para mostrar os dois lado a lado).

## Contraste

`src/contrast.test.ts` lê os tokens dos dois temas direto do `App.css` e exige ≥ 4,5:1 para todo par texto/fundo que o jogo desenha (texto e secundário sobre papel, hover e briefing; texto sobre superfície invertida; texto da ação primária; tintas de carga sobre o papel; texto sobre os três preenchimentos; cada cor de linha sobre papel e hover; texto e secundário sobre o `--company-wash` de cada empresa, calculado com a mesma porcentagem do `color-mix`; cada cor de código sobre o fundo do editor e a linha atual) e ≥ 3:1 para foco, seleção, borda do botão fantasma, ligações e barras de carga sobre o trilho. Também confere que o bloco escuro do `@media` é igual ao de `[data-theme='dark']`. Mudou uma cor? Rode `pnpm test`.

As linhas de 1px (`--line`) são divisórias, não limites de controle, e ficam de propósito abaixo de 3:1.

## Tipografia

| Papel | Fonte | Peso | Notas |
|---|---|---|---|
| Títulos | Barlow Condensed (`--display`) | 700 | Logo, título da fase, das páginas e dos cartões, cabeçalho do painel, valores dos medidores. `--tracking-tight`. |
| Rótulos e eyebrows | Barlow Condensed | 600 | Caixa-alta, `--text-label` a `--text-sm`, `--tracking-caps` (0.06em): "EMPRESA 1 · STARTUP", rótulos de seção, cabeçalhos de tabela. |
| Texto e botões | Barlow (`--sans`) | 400 e 600 | Corpo `--text-base` (15px), auxiliares `--text-xs`/`--text-sm`. Botões em 600, frase em caixa normal. |
| Números e código | JetBrains Mono (`--mono`) | 400 a 700 | Código da Oficina, req/s, ms, $, XP e todo número que o jogador compara. `tabular-nums` em tudo. |

| Token | Valor | Uso |
|---|---|---|
| `--text-label` | 12px | Rótulos em caixa-alta, cabeçalho de tabela, selo de chefão |
| `--text-xs` | 12px | Peças no canvas, rótulos de seção, código |
| `--text-sm` | 13px | Texto secundário, botões |
| `--text-base` | 15px | Corpo e botões |
| `--text-glyph` / `--text-glyph-lg` | 17px / 18px | O × dos botões redondos |
| `--title-xs` | 22px | Chefão na lista, estrelas, título do cartão de fase na Carreira |
| `--title-sm` | 24px | Título da folha, resultado, cartão do modo livre |
| `--title-meter-compact` | 26px | Medidor em telas até 1400px |
| `--title-md` | 28px | Logo, painel da direita, código, modal, blocos do perfil |
| `--title-lg` | 32px | Medidores, empresas, seções, destinos do Menu no celular |
| `--title-xl` | 40px | Título da fase sobre o canvas (`--title-sm` no celular) |
| `--title-2xl` | 44px | Título do modo livre e das páginas no celular, números do perfil |
| `--title-4xl` | 56px | Título das páginas (Carreira, Perfil, Oficina, Modo livre) |

Tracking: `--tracking-tight` −0.005em, `--tracking-caps` 0.06em, `--tracking-wide` 0.04em, `--tracking-stars` 0.08em, `--tracking-none` 0. Entrelinha: `--leading` 1.35.

As três são do Google Fonts (OFL), servidas pelo próprio site (`src/fonts/`, subconjunto latino), então nenhuma visita chama o Google.

Título nunca em sans comum nem em mono; texto corrido nunca em mono (mono é para número e código).

## Forma

| Token | Valor | Uso |
|---|---|---|
| `--radius-control` | 3px | Botões, tags, toasts |
| `--radius-card` | 3px | Cartões (briefing, folha de metas, resultado, empresas, modal) |
| `--radius-piece` | 3px | Peças no canvas, menu de contexto, avisos de várias linhas |
| `--radius-field` / `--radius-field-sm` | 3px / 2px | Blocos de código e opções de correção |
| `--radius-round` | 50% | Botões redondos de ícone, selos de passo |
| `--border-heavy` | 1.5px | A borda de tinta de uma etiqueta: botões, peças, cartões em destaque |
| `--shadow` | `0 2px 6px`, tinta a 14% | Só o que flutua sobre o piso: peças, painel da direita, popovers |
| `--hazard-height` | 6px | A faixa de risco sob a barra do topo |

Etiqueta e caixa: cantos quase retos. Divisória é linha de 1px `--line`; o contorno de algo que se pega ou se aperta é `--border-heavy` em `--ink`.

Tamanhos de controle: `--control-xs` 26px (× de peça e de definição), `--control-xs-touch` 30px (o mesmo × no celular), `--control-sm` 32px, `--control-md` 36px. Larguras de layout: `--inspector-width` 380px (o painel da direita, e o da direita num projeto da Oficina), `--tree-width` 200px (a árvore de arquivos de um projeto), `--piece-width` 184px, `--page-width` 1200px.

## Espaço

Base de 4px: `--space-2` a `--space-56`, nomeados pelo valor em px (2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 40, 48, 56). Os passos ímpares (3, 5, 7, 9) existem para as listas densas e não devem crescer. Cartões com 20–24px de respiro; o canvas é o centro e os painéis cedem espaço a ele.

### A barra do topo e os endereços

Toda tela começa pela barra do topo (`TopBar`, `.topbar`): faixa `--bar` escura nos dois temas, com a faixa de risco (`--hazard-height`, listras `--accent`/`--bar` a 45°) embaixo. Dentro dela: o logo (símbolo em `--accent`, leva a `/`, a fase atual), os destinos Carreira, Modo livre, Desafio do dia #N, Oficina e Perfil em Barlow 600, a patente e o XP (o número em mono `--accent`) e o seletor de tema. O destino aberto tem `aria-current="page"`, texto `--on-bar` e um traço amarelo de 3px embaixo; numa fase, Carreira fica marcada. A barra redefine a paleta para o que fica dentro dela (`--paper` vira `--bar`, `--ink` vira `--on-bar`, foco amarelo), então o seletor de tema e o botão Menu não precisam de variante. A barra é `sticky`, em `--z-menu`. Até 960px ela mostra só o logo e o botão **Menu**, que abre os destinos em tela cheia num `<dialog>` nativo (foco preso, Esc fecha e devolve o foco ao Menu), com os destinos em `--display` `--title-lg`, o atual sublinhado em amarelo, o XP e o tema.

Cada tela tem endereço, pela History API (`src/route.ts`, sem dependência de roteador): `/` fase atual, `/carreira`, `/perfil`, `/livre`, `/desafio`, `/oficina` (com `/oficina/projetos` e `/oficina/projetos/<id>`) e `/design`. Voltar e avançar do navegador trocam de tela; `?fase=&d=` (link compartilhado) continua abrindo o desenho em `/`, e `?oficina`/`?design` continuam valendo. Na Vercel, `vercel.json` reescreve esses caminhos para o `index.html`.

### Carreira e Perfil

Páginas comuns abaixo da barra (`.page`, largura `--page-width`): rótulo em caixa-alta `--ink-soft`, título condensado `--title-4xl` (`--title-2xl` no celular), seções separadas por linha `--line`.

- **Carreira** (`/carreira`): a ação principal é "Continuar: <fase>" (o botão amarelo). Cada empresa é uma seção (rótulo, nome em `--title-lg`, estado, orçamento) com um cartão por fase (`.phase-card`, `--radius-piece`): feita (✓ e estrelas), agora (superfície invertida `--ink`), aberta ("Jogar →"), trancada (`--ink-soft`, borda tracejada, cadeado e o porquê) e chefão (borda `--ink`). Embaixo, as peças que a empresa libera.
- **Perfil** (`/perfil`): patente em `--title-4xl`, XP com a barra de progresso e o que falta; três blocos (Carreira, Oficina, Desafio do dia) com o número em `--title-2xl`; conquistas em duas colunas (uma no celular).

### A tela da fase

Não há lateral: abaixo da barra do topo, o canvas ocupa a tela toda, e o resto flutua sobre ele ou corre embaixo dele. A mesma tela serve à carreira, ao modo livre e ao desafio do dia.

- **Bloco do título** (`.hud`, canto de cima à esquerda, `--z-hud`): onde a fase está (`.phase__where`, caixa-alta na cor de linha com a faixa antes), o título em `--display` `--title-xl` (`.phase__title`), a sequência do desafio e o aviso do desenho compartilhado. Embaixo, botões fantasma pequenos: **Briefing**, **Fases** (no modo livre, **Tráfego**; no desafio do dia, nenhuma) e **Metas** (no modo livre, **Medidas**), mais os caminhos de volta (Meus sistemas, Voltar à carreira). O aberto tem `aria-expanded` e fundo `--sunk` com borda `--ink`. Só os cartões pegam o ponteiro: o canvas em volta continua arrastável. Com o painel da direita aberto o bloco quebra a linha antes de chegar nele.
- **Briefing** (`.brief`): cartão `--company-wash` de até 380px, aberto ao entrar na fase; "Como montar" (as instruções do canvas) fica dobrado dentro dele, e Recolher o fecha. Ao rodar, recolhe sozinho. Rola por dentro se a janela for baixa.
- **Fases**: popover (`.popover`, `--radius-piece`) sob o botão com a lista da empresa (`.levels`: número, nome, ✓ e estrelas, cadeado, selo de chefão; a atual invertida). Abre com o foco na atual; setas, Home e End andam pelas abertas; Esc fecha e devolve o foco ao botão; sair dele com Tab ou clicar fora também fecha. Escolher uma fase abre a fase e põe o foco no botão Fases dela.
- **Dock** (`.dock`, embaixo, linha `--line` em cima): rótulo Peças, as peças em etiquetas (`.dock__part`: ícone, nome e preço em `--ink-soft`; trancada tracejada, em `--ink-soft`, com cadeado), com rolagem lateral quando não cabem; cada uma tem o ⓘ (`.part__info`) que abre a ficha da peça no painel da direita. Clique põe a peça no desenho; a que já está no limite fica desabilitada. Capacidade, preço por mês, o limite e o porquê do cadeado vão no `title` e em texto para leitor de tela. Depois, Recomeçar (fantasma) e **Rodar simulação** (o botão amarelo). No modo livre, um tráfego inválido aparece ali, antes dos botões.
- **Painel da direita** (`.inspector`, cartão `--radius-card` com borda `--line`, `--inspector-width`, `--z-float`, preso a 16px das bordas do palco): mostra uma coisa de cada vez, nesta ordem: o código de um desafio (`CodePanel`), a peça selecionada ou a ficha de uma peça, aberta pelo ⓘ, pelo Como funciona da peça selecionada ou pelo gargalo do resultado (`Inspector`: a ficha soma como funciona, números de `SPECS`, mundo real, o que o jogo simplifica e as fases, com cadeado nas bloqueadas; fechar a ficha aberta de uma peça do desenho volta a ela), a ligação selecionada (`LinkPanel`), ou então a folha da fase (`.side`). A folha abre por Metas ou sozinha ao rodar (o foco fica no Rodar, e o canvas reenquadra o desenho na parte livre); traz o resultado (veredito, estrelas, XP, Próxima fase, Compartilhar, gargalo com Como funciona, dicas e a linha do tempo), os medidores com sparkline, o controle para rever cada segundo e o selo de metas. No modo livre, Tráfego abre ali o editor de tráfego. Uma peça aberta por cima da folha não a fecha: ao sair, a folha volta. Fechar (× ou Esc) devolve o foco a quem abriu.
- **Esc** fecha só a camada de cima: menu de contexto, depois o popover de Fases, depois a definição de um termo, depois o painel da direita.
- **Celular (até 640px):** o bloco do título fica compacto em cima (título `--title-sm`), o canvas no meio e o dock embaixo, com as peças numa linha que rola e Recomeçar e Rodar (largo) abaixo dela. Briefing e o painel da direita sobem de baixo como folhas (`--z-sheet`, no máximo 60% do palco, cantos de cima arredondados).

### A Oficina (`/oficina`)

Página própria, carregada sob demanda com o editor. A barra do topo; abaixo, título condensado `--title-4xl` e linha de apoio. Abaixo, uma faixa horizontal de exercícios (`.oficina__strip`): pílulas agrupadas por empresa, com o nome da empresa em caixa-alta antes de cada grupo na cor da linha dela (`data-company`; o aquecimento não tem e fica `--ink-soft`). O exercício aberto tem `aria-pressed` e borda `--ink`, o que passou mostra as estrelas; setas esquerda e direita andam pela faixa, que rola na horizontal em tela pequena. Embaixo, duas colunas com `flex-wrap`: à esquerda empresa, rota em `--display` `--title-lg`, enunciado, editor e botões (`flex: 999 1 560px`); à direita resultados, tabela de metas, dicas e solução de referência (`flex: 1 1 380px`). Até cerca de 900px as colunas empilham.

- **Editor:** CodeMirror 6 em modo TypeScript, borda `--line`, `--radius-field`, fundo `--paper`, mono `--text-xs`, altura mínima de 240px e no máximo 60% da tela. Realce colorido com os tokens `--code-*` (ver Código colorido). Linha atual em `--sunk`. Tab indenta; Esc e depois Tab sai do editor (a nota abaixo dele diz isso).
- **Ações:** Rodar testes (fantasma, só os testes visíveis), **Enviar** (o botão amarelo, visíveis e escondidos) e Voltar ao início (fantasma pequeno, pede confirmação e volta ao código inicial). Rodando, o botão fica `aria-busy` e uma linha `role="status"` anuncia o andamento e o resultado.
- **Resultados:** um cartão `--radius-field` por teste, "Passou" em `--ok` ou "Falhou" em `--hot` (é estado, como no selo), a mensagem, um link "Linha N" que leva o cursor à linha do erro, e Esperado/Recebido em blocos `.code`. Teste escondido mostra só a mensagem.
- **Dicas e referência:** cada envio que falha libera uma dica (lista numerada). A solução de referência e a explicação aparecem só depois de um envio que passa.
- O código fica salvo por exercício em `gargalo:oficina:code:<id>`.

Abaixo da linha de apoio, duas abas (`.segmented` com links, `aria-current="page"` invertido): **Exercícios** (`/oficina`, tudo acima) e **Projetos** (`/oficina/projetos`). A linha de apoio muda com a aba.

- **Lista de projetos** (`/oficina/projetos`): cartão `--radius-card` "Novo projeto" com nome, framework (rádios Hono e fetch puro) e **Criar projeto** (o botão amarelo da tela), que abre o projeto novo. Embaixo, um projeto por linha entre hairlines: nome em `--display` `--title-xs` (link), selo do framework (pílula `--line`, `--ink-soft`) e Renomear e Apagar (fantasmas pequenos). Renomear troca a linha por um campo (Esc cancela); Apagar pede confirmação e apaga os arquivos e o banco de desenvolvimento (IndexedDB) do projeto.
- **Projeto aberto** (`/oficina/projetos/<id>`, #205): o jogador acha em três lugares fixos o que fazer (a guia), onde rodar (Rodar testes, embaixo do editor) e onde ver o resultado (o painel embaixo do editor). Uma grade de três colunas: árvore (`--tree-width`), editor com a saída embaixo, e a guia (`--inspector-width`). Abaixo de 1100px a guia desce para baixo da saída; até 900px uma zona por vez, pelas abas Guia, Código e Saída, abrindo em Guia.
  - **Cabeçalho e faixa do curso** (`.faixa`): ← Projetos, o nome, o selo do framework e Baixar projeto (link, no fim da linha). Embaixo, "Curso · Etapa N de M: título" e cada etapa numa doca: número em mono, feita com fundo `--ok-wash`, a atual com o número em amarelo e borda `--ink`, a fechada tracejada e sem clique (abre quando a anterior passa).
  - **Árvore** (`.projeto__tree`): pastas saem dos caminhos, em `--ink-soft`, recuadas `--space-12` por nível; cada arquivo é um botão, o aberto com borda `--ink` (`aria-current`). Novo arquivo é o + no cabeçalho da árvore; Renomear (✎) e Apagar (×) ficam na linha do arquivo aberto (`src/index.ts` não se renomeia nem se apaga). Novo e Renomear abrem um campo com o caminho inteiro (`src/routes/x.ts`), e o motivo de um nome recusado aparece em `--hot` (`role="alert"`).
  - **Editor**: ocupa a altura que sobra na janela (no mínimo 240px). As abas dos arquivos abertos (pílulas `--line`, a ativa com borda `--ink`, × para fechar) só aparecem com dois ou mais abertos. O mesmo CodeMirror dos exercícios; `.sql` e o resto ficam em texto mono, sem cor. Salva sozinho no projeto (`gargalo:oficina:projeto:<id>`) logo depois de parar de digitar. Ctrl+Enter roda os testes de qualquer lugar do projeto.
  - **Saída** (`.projeto__panel`, embaixo do editor): abas Testes, Requisição, Banco e Console, com Rodar testes no fim da mesma linha (fantasma quando a etapa tem passos guiados, porque o cartão do passo já tem o amarelo). Testes mostra o andamento (`role="status"`), as estrelas, o erro explicado e cada teste com "Ir para arquivo:linha"; passou, o botão amarelo leva à próxima etapa. Requisição é o cliente HTTP. Banco lista as tabelas em pílulas, mostra as linhas da escolhida numa `.sheet` que rola, Aplicar migrações e Resetar banco (pede confirmação). Console mostra as linhas das requisições com o nível em caixa-alta (`--ink-soft`, aviso em `--warm`, erro em `--hot`), com o mesmo link para a linha do erro.
  - **Guia** (`.projeto__side`, cartão `--radius-card`): abas Passo, OpenAPI e Carga. Passo mostra só o passo atual; Copiar contexto e Perguntar à IA são links embaixo dele; arquivos e boas práticas, dicas e documentação ficam fechados num `<details>` cada (as dicas abrem sozinhas numa etapa sem passos guiados).

## Camadas

| Token | Valor | Uso |
|---|---|---|
| `--z-under` | −1 | Mancha do mapa da carreira |
| `--z-float` | 5 | Lixeira, painel da direita |
| `--z-hud` | 7 | Bloco do título da fase e o popover de Fases, sobre o canvas e o painel |
| `--z-toast` | 6 | Toasts |
| `--z-menu` | 20 | Menu de contexto, barra do topo |
| `--z-sheet` | 30 | Briefing e painel da direita como folha inferior no celular |

## Estados

- **Foco:** anel `--focus-width` (2px) `--focus`, afastado 2px. Sobre superfície invertida, `--on-ink`. Em controles segmentados o anel fica para dentro, porque o grupo corta o que sai da borda.
- **Desabilitado:** `--disabled-opacity` (0.5) e cursor proibido. Fases bloqueadas e passos futuros não esmaecem: ficam em `--ink-soft` com cadeado.
- **Carregando:** `aria-busy="true"` no botão. Ele não esmaece, troca o cursor e mostra um anel girando antes do texto (pontilhado e parado com `prefers-reduced-motion`).
- **Hover:** `--sunk` em linhas e botões fantasma, `--accent-hover` na ação primária, inversão (`--ink`) em menus e botões redondos.

## Componentes

- **Botão** (`.btn`): etiqueta com borda de tinta `--border-heavy`, `--radius-control`, Barlow 600 `--text-base` em caixa normal, 12px × 24px.
  - `.btn--primary`: `--accent` com texto e borda `--on-accent`. Um por tela.
  - `.btn--ghost`: transparente com borda `--ink`; hover em `--paper`.
  - `.btn--small`: 5px × 12px, `--text-sm`.
- **Abas** (`.segmented`): grupo de botões com `aria-pressed`; o pressionado é invertido. `.segmented--small` no seletor de tema.
- **Painel** (`.inspector`): cartão sobre a direita do canvas, com cabeçalho condensado e régua de ganhos e custos (`.ledger`). No celular vira folha inferior. Ver "A tela da fase".
- **Dock** (`.dock`) e **popover** (`.popover`): ver "A tela da fase".
- **Peça no canvas** (`.node`): papel, borda `--line`, `--radius-piece`, título em `--display` caixa-alta. A peça Usuários é invertida. Carga pinta o fundo com o preenchimento do estado (`.heat--warm`, `.heat--hot`, `.heat--down` com listras).
- **Ligações:** traço `--ink-soft`, mais grosso quanto mais tráfego passa; selecionada em `--accent`; disjuntor aberto pontilhado em `--hot`, meio-aberto tracejado em `--warm`.
- **Briefing da fase** (`.brief`): cartão `--company-wash` (ou `--wash` sem empresa), `--radius-card`.
- **Selo** (`.sheet`): folha de metas com borda `--line` e `--radius-card`, cabeçalhos em caixa-alta, valor medido na tinta do estado.
- **Medidor** (`.meter`): nome em caixa-alta, valor condensado, sparkline em `--ink` com a meta tracejada em `--line`; `.is-bad` pinta valor e linha de `--hot`.
- **Toast** (`.toast`): etiqueta `--ink` com texto `--on-ink`; `.toast--notice` para avisos de várias linhas usa `--radius-piece`.
- **Modal** (`.profile`): `<dialog>` nativo (foco preso, Esc, volta o foco), cartão `--radius-card` sobre `--backdrop`. O Perfil virou página; o modal fica como padrão para o que precisar dele.
- **Barra do topo** (`.topbar`) e **Menu** (`.topbar__sheet`): ver "A barra do topo e os endereços".
- **Cartão de fase** (`.phase-card`): ver "Carreira e Perfil".
- **Menu** (`.menu`): cartão `--radius-piece`; itens ficam invertidos no hover e no foco.
- **Código** (`.code`): bloco mono `--text-xs` com borda `--line` e `--radius-field`.

## Não faça

- Branco puro como fundo: o piso é `--floor`, o papel é `--paper`.
- Amarelo fora dos seus dois sentidos (ação primária, onde você está) e da faixa de risco. Mais de um botão amarelo por tela.
- Amarelo como traço fino ou texto sobre papel claro: não tem contraste. Sobre o amarelo, sempre `--on-accent`.
- Cor saturada fora dos seus significados (ação primária, empresa, carga, código). Cor de empresa nunca indica estado, e cor de carga nunca indica empresa.
- Texto corrido em mono, ou número que o jogador compara fora do mono.
- Pastéis como cor de interface fora do estado de carga.
- Sombra em algo que não flutua sobre o piso.
- Valor solto no CSS: se faltar um token, crie no topo do `App.css`, nos dois temas se for cor, e documente aqui.
