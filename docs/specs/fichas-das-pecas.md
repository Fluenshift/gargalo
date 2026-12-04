# Ficha de cada peça (#217)

Status: aprovada pelo dono em 2026-12-04 (épico #216). Primeira entrega do épico.

## Por quê

O jogador monta a arquitetura certa e passa de fase sem saber como a peça funciona por dentro. Hoje o inspetor mostra o `Concept` de `src/concepts.ts` (o que é, quando usar, ganhos, custos, erros comuns), com textos de até 160 caracteres. A **ficha** completa isso: como a peça funciona, os números dela no jogo, o equivalente no mundo real e as fases que dependem dela.

## Decisões

| # | Decisão | Escolha |
|---|---|---|
| 1 | Onde abre | No ⓘ de cada peça da barra de peças e no inspetor, como painel lateral (o mesmo lugar do inspetor), com × e Esc para fechar. No celular, a folha de baixo que o inspetor já usa. |
| 2 | Conteúdo | O `Concept` de hoje, mais três campos em `src/concepts.ts`: `howItWorks` (2 a 4 frases: o mecanismo, como TTL e LRU no cache, round-robin no balanceador), `realWorld` (serviços equivalentes, cada um com `url` oficial) e `simulated` (1 frase: o que o motor modela e o que simplifica). |
| 3 | Números no jogo | Lidos de `SPECS` em `src/sim/model.ts` (capacidade, latência, custo, com `priceLabel`), nunca escritos à mão na ficha. |
| 4 | Fases | As fases da carreira que liberam ou usam a peça, lidas de `src/career.ts` e `src/levels.ts`, cada uma com link para a fase, com cadeado nas bloqueadas. |
| 5 | Ligação com o resumo | O resumo depois da fase, que já aponta a peça que foi o gargalo (`src/sim/debrief.ts`), ganha o link "Como funciona o <peça>" para a ficha dela. |
| 6 | Todas as peças | Cada `Kind` de `src/sim/model.ts` tem ficha completa; um teste em `src/concepts.test.ts` exige `howItWorks`, `realWorld` com `url` https e `simulated` para todas. |

## Fora de escopo

Animação do mecanismo, ficha de conceitos que não são peça (TTL, partida a frio ficam no glossário), tradução.

## Pronto quando

- Toda peça tem ficha completa, e o teste da decisão 6 passa.
- O ⓘ da barra, o inspetor e o resumo da fase abrem a ficha certa.
- Gate do CLAUDE.md verde e `verify-ui` da ficha a 1440, 1280 e 390 px, aberta pela barra e pelo resumo.
