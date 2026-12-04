# Oficina na IDE: o curso vira um briefing de produto (#214)

Status: proposta em 2026-12-04, aguardando aprovação do dono. Muda `docs/specs/oficina-projetos.md` nas decisões 1, 3 e 7; o resto (frameworks, PGlite, pacotes, checklist) fica.

## Por quê

Hoje o curso é um tutorial de encanamento. O de E-commerce abre com "Crie o app", `/ola`, "Ligue o arquivo no index" e `/health`, segue com um CRUD de produtos solto e deixa a autenticação para o fim, quando todo pedido deveria ter dono desde o começo. Não há loja, cliente nem regra de negócio. O passo diz o que digitar e o teste confere o que foi digitado, então o jogador termina sem ter feito a parte difícil do trabalho: ler um requisito e decidir as rotas, as tabelas, as consultas e os erros.

E o editor do site é um ambiente que o jogador nunca vai usar no trabalho. Lá ele tem IDE, terminal, git, `npm test` e um banco local.

O jogo continua sendo o juiz: os testes de aceitação, o checklist e as estrelas são o que a Oficina tem de melhor, e não mudam.

## Decisões

| # | Decisão | Escolha |
|---|---|---|
| 1 | Onde se escreve | Na IDE do jogador. O site entrega um **kit** e **avalia** o que volta. O editor do site fica como "Editar no navegador", para ajustes pequenos e para quem está sem computador, e nenhum curso depende dele. |
| 2 | O kit | Um `.zip`, gerado no navegador como o "Baixar projeto" de hoje (`exportar.ts`): `package.json` com as versões exatas que o site roda, `src/` com o esqueleto, `migrations/`, o Postgres local (PGlite, sem Docker), `npm test` com os testes **visíveis** da entrega atual e `npm start`. O kit é o mesmo projeto que o "Baixar projeto" exporta, só que com a entrega seguinte nos testes. |
| 3 | Enviar | Na tela do curso, **Enviar pasta**: o jogador escolhe a pasta do projeto (`<input type="file" webkitdirectory>`) ou solta um `.zip` (`zip.ts` já descompacta). O site lê `src/**` e `migrations/**` e ignora `node_modules`, `.git`, `src/infra/` (que é do kit) e o resto. Limite: 200 arquivos e 2 MB. |
| 4 | Avaliar | O que já existe: o worker roda o código enviado no PGlite com os testes visíveis, os **escondidos** (só no site) e o checklist, e mostra o resultado no painel de Testes da #205. O envio é salvo como a versão do projeto no site, que o editor do navegador abre. |
| 5 | Limites do ambiente | O site roda `fetch(req, env)` num worker, não Node. O kit trava isso: `tsconfig` sem tipos do Node em `src/`, e o lint do kit acusa `import` de pacote fora da lista (`hono`, `hono/jwt`, `zod`). Se o envio tiver um, o site diz o arquivo, a linha e o motivo, antes de rodar. |
| 6 | O curso como briefing | A guia deixa de ser "passo a passo do que digitar" e vira o documento de um produto, em quatro seções. **Regras de negócio** numeradas (RN-1, RN-2…), cada uma com o teste que a confere. **Contrato**: cada endpoint com entrada, saída, status e erros, em exemplos de requisição e resposta (vira o OpenAPI de referência). **Entregas**: a sequência, cada uma com o que precisa funcionar e as regras que entram. **Documentação**: os conceitos e as consultas de cada entrega (SQL de exemplo, transação, índice), ligados às páginas oficiais como hoje. |
| 7 | Quanto guiar | Por entrega, uma lista curta de **marcos** ("a tabela existe", "POST cria", "o erro 409 sai") que o jogador confere no site, e as dicas progressivas de hoje. Sem bloco de código para copiar: o exemplo de código fica na documentação, como referência, não no passo. |
| 8 | Testes escondidos | Só no site, para que passar não seja copiar a resposta do teste. Cada escondido cita a regra de negócio que confere ("RN-4: estoque não fica negativo"), para que a falha ensine sem entregar o caso. |
| 9 | Primeiro curso | O E-commerce reescrito como **uma loja de café**: cadastro e login primeiro (RN: todo pedido tem dono), catálogo com estoque, pedido que congela o preço, baixa o estoque numa transação e passa por `aberto → pago → enviado`, e listagem paginada dos pedidos do cliente. As soluções de referência e os testes de hoje viram a base; os passos de encanamento (`/ola`, "ligue no index") saem. |
| 10 | Os outros cursos | Banco, Busca, JWT, Rate limit, Webhooks e Revisão já têm um problema de produto; ganham o formato da decisão 6 numa segunda fase, sem reescrever o conteúdo. |

## O que acontece com o que existe

- **Projetos salvos**: continuam abrindo no editor do navegador e podem ser enviados como hoje; nada se perde.
- **Passos guiados (`steps`)**: os `file`/`request` checks viram os marcos da decisão 7. O texto de "Faça agora" com código para digitar sai dos cursos que forem reescritos.
- **`exportar.ts` e `tests/suporte.ts`**: viram a base do kit. Hoje eles exportam os testes das etapas já passadas; o kit exporta também os visíveis da entrega seguinte.
- **Revisão de código**: o kit traz a API com os bugs plantados; o resto é igual.
- **Lado de fora**: o kit roda na máquina sem a loja de teste dos webhooks fazer falta, porque `src/infra/loja.ts` já vai junto (#210).

## Fases

1. **Enviar e avaliar** (decisões 3, 4 e 5) nos cursos de hoje. Já entrega o fluxo IDE → site sem mexer em conteúdo.
2. **Kit** (decisão 2): "Baixar kit da entrega" no lugar de "Baixar projeto", com `npm test` da entrega atual.
3. **Briefing** (decisões 6, 7 e 8) e o curso da loja de café (decisão 9), escrito com a spec do conteúdo aprovada antes.
4. Os outros cursos no formato novo (decisão 10).

Cada fase é um PR com o gate verde e o `verify-ui` nas telas que muda.

## Fora de escopo

Servidor para rodar o código do jogador, outro runtime que não o worker (Node, Bun), pacotes fora da lista, integração com GitHub (enviar por URL de repositório) e correção por IA.

## Perguntas para o dono

1. O editor do navegador fica como alternativa (decisão 1) ou sai de vez? A recomendação é ficar, porque o jogo também roda no celular.
2. O primeiro curso é uma loja de café (decisão 9) ou outro produto?
3. Os testes escondidos (decisão 8) podem existir? Sem eles, o jogador pode passar com um `if` para cada caso visível.

## Pronto quando

- Um projeto escrito fora do site, enviado como pasta ou `.zip`, é avaliado com as mesmas estrelas que o mesmo código teria no editor do site (teste em `src/oficina/projeto/`).
- O kit baixado roda `npm install && npm test` numa máquina limpa e falha nos testes da entrega atual até ela ser feita; um teste confere isso como o do `tests/suporte.ts` exportado faz hoje.
- O curso da loja de café tem, por entrega, solução de referência que passa com 3 estrelas e código ingênuo que falha, nos dois frameworks, como todo curso hoje.
- Gate do CLAUDE.md verde e `verify-ui` no envio e na guia nova.
