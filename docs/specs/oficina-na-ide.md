# Oficina na IDE: o curso vira uma especificação de backend (#214)

Status: aprovada pelo dono em 2026-12-04 (épico #216). Substitui as decisões 1, 3, 6, 7 e 8 de `docs/specs/oficina-projetos.md`; ficam os frameworks, o PGlite e a lista de pacotes.

## Por quê

O jogador é iniciante. Os cursos de hoje mandam digitar blocos de encanamento (`/ola`, "ligue no index") e cobram, num checklist, práticas que ninguém ensinou antes (paginação por cursor, idempotência). Falta o que o trabalho pede: ler a especificação de um produto e construir o backend dela, passo a passo, na própria IDE. E hoje boa parte do código sai de um agente: o jogador precisa ler código pronto, entender e consertar.

O site continua o **juiz**: testes de aceitação e estrelas, medidos pelo que a API faz.

## Termos

Use sempre estes, nos cursos, no código e nos textos:

- **Briefing**: o documento do produto que a guia mostra (decisão 5).
- **Entrega**: o que hoje é a etapa. **Passo**: uma instrução da sequência da entrega (decisão 6).
- **Kit**: o `.zip` da entrega atual, que o jogador abre na IDE. **Envio**: a pasta ou o `.zip` que volta para o juiz.
- **Mudança de requisito**: o pedido do cliente que chega na última entrega e vale a 3ª estrela (decisão 7).

## Decisões

| # | Decisão | Escolha |
|---|---|---|
| 1 | Onde se escreve | Na IDE do jogador. A Oficina é para computador; abaixo de 900 px ela mostra o briefing e diz que kit e envio pedem um computador. |
| 2 | Kit | Gerado no navegador por `exportar.ts`: `package.json` com as versões que o juiz roda, `src/` com o esqueleto, `migrations/`, PGlite local, `bun start`, e `bun run test` com os testes visíveis da entrega (`tests/suporte.ts`). Roda com Bun desde a #235 (decisão 6 de `aprender-do-zero.md`). |
| 3 | Envio | **Enviar pasta** (`<input type="file" webkitdirectory>`) ou soltar um `.zip` (`zip.ts`). O juiz lê `src/**` e `migrations/**`, até 200 arquivos e 2 MB, e guarda o envio como a versão do projeto no site. `node_modules`, `.git` e `src/infra/` (do kit) ficam de fora. |
| 4 | Ambiente | O juiz roda `fetch(req, env)` no worker com PGlite de hoje. Pacotes aceitos: `PACKAGES` em `src/oficina/projeto/modules.ts`. O kit traz `tsconfig` sem tipos do Node em `src/` e um lint que aponta import fora da lista; o juiz responde a esse import com arquivo, linha e motivo, antes de rodar. |
| 5 | Briefing | Quatro seções. **Regras de negócio** numeradas (RN-1…). **Contrato**: cada endpoint com entrada, saída, status e erros, em exemplos (é o OpenAPI de referência). **Entregas**, na ordem. **Documentação**: conceitos e consultas de cada entrega, com link para a página oficial. |
| 6 | Passos | O passo diz o que construir, em que arquivo, e qual entrada da documentação ensina: "Crie `migrations/002_pedidos.sql` com `pedidos` e `itens` (RN-3). Veja *Chave estrangeira*." Boa prática entra assim, ensinada no passo que a pede. O jogador escreve na IDE e envia; o juiz confere o passo com os checks `file` e `request` de hoje. O código de exemplo mora na documentação, como padrão a adaptar. |
| 7 | Estrelas | Pelo comportamento. ★ testes visíveis da entrega; ★★ também os **escondidos** (casos de borda das regras, só no juiz); ★★★ também a **mudança de requisito** da última entrega, cujo teste troca uma implementação (um repositório em memória, outro canal de aviso) e passa quando o código depende de interfaces. Cada falha cita a regra ("RN-4: o estoque não fica negativo") e o passo onde ela entra. |
| 8 | Checklist | Sai: `src/oficina/projeto/checklist.ts` e as estrelas por prática. |
| 9 | Produtos | Vários, um por curso, do simples ao completo: começa por uma **lista de tarefas** (CRUD, validação, dono da tarefa) e segue para produtos com mais regras (loja com estoque e pedido, banco, busca). Os cursos de hoje (E-commerce, Banco, Busca, JWT, Rate limit, Webhooks) viram produtos com briefing, reaproveitando referências e testes. |
| 10 | Revisão de código | Tipo de curso próprio: um projeto pronto, "escrito por um agente", que passa nos testes visíveis e esconde problemas (vazamento de dados, N+1, uma classe que faz tudo, dependência concreta onde cabe interface). O jogador lê, acha e refatora sem quebrar os testes. É onde SOLID e design patterns aparecem com nome, cada um com a sua entrada de documentação. A Revisão de hoje é o primeiro. |

## O que acontece com o que existe

- `src/Projetos.tsx`: o editor, a árvore de arquivos e o painel Banco saem; a tela do projeto fica com briefing, passos, Enviar e o painel de Testes da #205. Requisição, Console, OpenAPI e Carga usam o último envio.
- Projetos salvos viram o primeiro envio do projeto, e o kit de cada um sai com os arquivos dele: nenhum código se perde.
- `steps` dos cursos: os checks ficam e conferem o envio; os textos são reescritos no formato da decisão 6.
- `exportar.ts` e `tests/suporte.ts` são a base do kit; o kit inclui os visíveis da entrega atual.

## Fases

Um PR por fase, com o gate verde e o `verify-ui` nas telas que muda. A fase termina quando o seu critério passa.

1. **Envio e juiz** (3, 4) nos cursos de hoje. Pronto: um projeto escrito fora do site, enviado como pasta e como `.zip`, recebe o mesmo resultado que o mesmo código recebe hoje no editor (teste em `src/oficina/projeto/`).
2. **Kit** (2). Pronto: o kit de uma entrega roda `bun install && bun run test` numa pasta limpa e falha até a entrega ser feita.
3. **Estrelas e tela** (1, 7, 8): o editor e o checklist saem; estrelas por visíveis, escondidos e mudança de requisito. Pronto: `verify-ui` a 1440 e 1280 px mostra kit → envio → estrelas, e a 390 px mostra o aviso.
4. **Lista de tarefas** (5, 6, 9), com o conteúdo (regras, contrato, entregas, passos) aprovado pelo dono antes. Pronto: cada entrega tem referência com 3 estrelas e código ingênuo que falha, nos dois frameworks; cada passo tem check que passa na referência e falha onde o jogador parte.
5. **Os outros produtos e a revisão** (9, 10): um PR por curso, com o critério da fase 4.

## Fora de escopo

Servidor para rodar o código do jogador, outro runtime além do worker, pacotes fora de `PACKAGES`, envio por URL de repositório, correção por IA.
