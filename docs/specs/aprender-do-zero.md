# Oficina: aprender do zero e lembrar depois (#235)

Status: decisões do dono em 2026-12-05 (fim do documento); o conteúdo de Fundamentos ainda passa pelo dono antes da fase 4. Vale para a Oficina na IDE (`docs/specs/oficina-na-ide.md`) e vem antes da fase 4 dela (Lista de tarefas), porque muda o formato do passo que aquela fase escreve.

## Por quê

O jogador é iniciante (`PRODUCT.md`), mas a Oficina não ensina do zero e o que ela ensina não fica. O dono apontou quatro causas (2026-12-05), conferidas no código:

1. **Começa no meio.** O primeiro curso pede TypeScript, rotas e SQL logo no passo 2. Desde a fase 3 da #214 o jogador também precisa de runtime, terminal e IDE, e nada ensina isso.
2. **Os passos mandam copiar.** São 18 passos "Digite em …" (`exact: true`) e mais 33 chamadas de `digite()` (JWT, Rate limit, Webhooks). O jogador cola, os testes passam e ele não escreveu nada.
3. **Nada volta.** Um conceito aparece num passo e nenhum outro momento o retoma. Ao fim da entrega, o jogador não sabe dizer o que aprendeu.
4. **A tela não diz o que ler primeiro.** Briefing, passo, dicas, arquivos, kit, envio e as abas Requisição/Console/OpenAPI/Carga aparecem juntos.
5. **O texto é da época do editor.** "Clique em Abrir" aparece 54 vezes nos textos dos cursos, a aba ou o painel Banco 10 vezes e "aberto no editor" uma vez. Essas coisas saíram na fase 3.

A #233 já mudou a documentação: o jogador vê só a página oficial. A explicação com as nossas palavras fica no "Por quê" do passo.

## Decisões

| # | Decisão | Proposta |
|---|---|---|
| 1 | Trilha de fundamentos | Um curso **Fundamentos** antes da Lista de tarefas, no mesmo formato (briefing, kit, envio, estrelas). O produto é um **Mural de recados**: a menor API que precisa de rota, JSON, status e uma tabela. Cada entrega apresenta uma coisa só (ver "Fundamentos" abaixo). Não dá para pular: a Lista de tarefas abre quando Fundamentos termina. |
| 2 | Passo sem cola | O passo diz o objetivo, a regra (RN-n), o arquivo e o link da documentação oficial. O código vem em três níveis, que diminuem ao longo do curso: **exemplo** com outros nomes (um padrão para adaptar, não a resposta), depois **lacuna** (o esqueleto com `/* … */` onde entra a parte nova) e por fim **só a regra**. Fundamentos usa exemplo nas entregas 1 a 3. A Lista de tarefas começa na lacuna, e os produtos seguintes partem só da regra. `exact: true` e `digite()` saem dos cursos reescritos. |
| 3 | Revisão do aprendido | Ao passar na entrega, um cartão **O que você aprendeu** lista os conceitos (com link oficial) e faz 2 ou 3 perguntas de múltipla escolha sobre eles. Na entrega seguinte, antes do kit, voltam 1 ou 2 perguntas das entregas anteriores (recordar depois de um tempo fixa mais do que reler). A resposta errada mostra o porquê e o passo onde o conceito entrou. Acertar todas as perguntas da entrega dá a **estrela de revisão**, ao lado das três do código, e cada acerto dá XP. As respostas ficam no navegador, com as estrelas. |
| 4 | Ordem da tela | Uma coluna, na ordem do trabalho: **1 entrega** (o que construir, regras e contrato dela) → **2 passo atual** → **3 kit** → **4 envio** → **5 resultado**. Dicas e "Arquivos da etapa" aparecem depois de um envio que falhou. As abas Requisição, Console, OpenAPI e Carga aparecem a partir da entrega que as ensina; antes disso ficam ocultas. |
| 5 | Texto atual | Um teste nos cursos recusa as palavras da época do editor ("Clique em Abrir", "aba Banco", "painel Banco", "no editor"). Os passos atuais passam a dizer "crie o arquivo na sua IDE" e "rode `bun run test`". Isso sai antes do resto, porque hoje o jogador lê instrução que não existe. |
| 6 | Runtime do kit | **Bun** no lugar de Node. O kit roda com `bun install`, `bun run test` e `bun start`, e o Bun roda TypeScript sem `tsx`. O juiz continua no worker do navegador (decisão 4 da #214); o que muda é só o que o jogador instala e digita. |
| 7 | Cursos de hoje | E-commerce, Banco, Busca, JWT, Rate limit e Webhooks saem da Oficina quando Fundamentos e a Lista de tarefas entrarem. Referências, testes e checks ficam no repositório para os produtos seguintes da #214 (decisão 9 de lá). Projetos salvos nesses cursos continuam abrindo, só para baixar o kit com os arquivos do jogador. |

## Fundamentos: Mural de recados

> **Cliente:** a turma quer um mural onde cada aluno deixa um recado. A tela já existe; falta a API.

| Entrega | Conceito novo | O que o jogador faz | Nível do código |
|---|---|---|---|
| 0. A máquina | Bun, terminal, IDE, `bun install`, `bun run test` | Instala o Bun pela página oficial, baixa o kit, abre a pasta na IDE e vê o teste falhar | passo a passo, com print de cada tela |
| 1. Primeira resposta | HTTP: método, caminho, status, corpo | `GET /ola` responde `{ "mensagem": "olá" }` e testa no navegador e no `bun run test` | exemplo |
| 2. TypeScript que serve | tipos, função, objeto, `async/await` | uma função `saudacao(nome)` tipada; `GET /ola?nome=Ana` | exemplo |
| 3. Quando dá errado | status 400 e 404, JSON de erro | nome vazio → 400; rota que não existe → 404 | exemplo |
| 4. Uma tabela | SQL: `CREATE TABLE`, `INSERT`, `SELECT`, parâmetros `$1` | `migrations/001_recados.sql` e uma consulta | lacuna |
| 5. Rota e banco juntos | ler o corpo, gravar, listar | `POST /recados` e `GET /recados` | lacuna |

As estrelas seguem a decisão 7 da #214: visíveis, escondidos e, na entrega 5, uma mudança de requisito simples (o mural passa a mostrar os recados do mais novo para o mais antigo).

## Fases

Um PR por fase, com gate verde e `verify-ui` nas telas que mudam.

1. **Texto atual e Bun** (decisões 5 e 6). Pronto: o teste recusa as palavras antigas, todos os cursos passam e o kit de uma entrega roda `bun install && bun run test` numa pasta limpa. 
2. **Ordem da tela** (decisão 4). Pronto: `verify-ui` a 1440 e 1280 px mostra entrega → passo → kit → envio → resultado, e dicas só depois de um envio que falhou.
3. **Revisão do aprendido** (decisão 3). Pronto: o cartão aparece ao passar numa entrega, as perguntas voltam na seguinte, acertar todas dá a estrela de revisão e cada acerto dá XP; teste em `src/oficina/projeto/`.
4. **Fundamentos** (decisões 1 e 2), com o conteúdo aprovado pelo dono antes. Pronto: o critério da fase 4 da #214 (referência com 3 estrelas e código ingênuo que falha, nos dois frameworks; cada passo com check que passa na referência e falha onde o jogador parte).
5. **Lista de tarefas** (fase 4 da #214), já escrita no nível lacuna da decisão 2, e os cursos de hoje saem (decisão 7).

## Decisões do dono (2026-12-05)

1. **Runtime:** Bun no lugar de Node (decisão 6). A entrega 0 ensina a instalar o Bun pela página oficial.
2. **Pular Fundamentos:** não dá; a Lista de tarefas abre depois de Fundamentos.
3. **Perguntas da revisão:** valem estrela e XP (decisão 3).
4. **Cursos de hoje:** saem (decisão 7).

## Fora de escopo

Vídeo, correção por IA, repetição espaçada com agenda (a volta das perguntas é só na entrega seguinte), conta ou progresso fora do navegador.
