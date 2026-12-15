# Modo entrevista (#142)

Status: proposta. As quatro decisões de base são do dono (2026-12-15): avaliação pelo simulador mais um checklist que o próprio jogador marca, sem IA; menu próprio; três enunciados na primeira versão; cronômetro visível que não corta. O resto desta spec espera aprovação, principalmente as perguntas do fim.

O jogador é iniciante (`PRODUCT.md`). A entrevista de system design é onde ele vai precisar do que o jogo ensina. O modo treina o formato dela: entender o pedido, estimar, desenhar e defender as escolhas. Ele não ensina peça nova. Usa só o que a Carreira já apresentou.

## Onde fica

- Página **Entrevistas** (`/entrevistas`) na barra do topo, ao lado de Incidentes, no mesmo formato da lista de incidentes: um cartão por enunciado, com estrelas e o melhor tempo.
- Abre depois que o jogador termina a primeira empresa da Carreira (Startup). Antes disso, o item aparece trancado, com o motivo, como as peças trancadas.
- Cada entrevista abre em `/entrevistas/<id>`.

## Como uma entrevista corre

A tela é a da fase (o mesmo `Board`), com um painel de entrevista no lugar do painel de metas. O painel tem quatro etapas, na ordem de uma entrevista real. O jogador pode voltar a qualquer uma.

1. **Requisitos.** O enunciado vem curto e vago, como numa entrevista ("Desenhe um encurtador de links"). O jogador pode fazer até 5 perguntas de uma lista fixa ("Quantos links novos por dia?", "Os links expiram?") e lê as respostas. A carga e as metas saem dessas respostas. Ele anota os requisitos num campo de texto livre.
2. **Estimativas.** Três campos numéricos: pico de req/s, proporção de leituras e armazenamento em um ano. O jogo confere cada um contra uma tolerância (±50%, porque estimativa é ordem de grandeza) e mostra a conta certa depois da resposta.
3. **Arquitetura.** O jogador monta o desenho no tabuleiro e roda o simulador com a carga do enunciado, com metas de disponibilidade, p99 e custo, como numa fase. Pode rodar quantas vezes quiser.
4. **Decisões.** Um campo de texto livre: qual é o gargalo e o que ele trocou por quê. Depois de enviar, aparecem o checklist da rubrica e a resposta-modelo. O jogador marca o que a resposta dele cobriu.

O **cronômetro** de 45 min fica visível desde a abertura. Ele não encerra nada, e o tempo final aparece no resultado e no cartão da lista.

## Avaliação

| Estrela | Como ganha | Quem confere |
|---|---|---|
| 1 | A arquitetura passa nas metas do enunciado | Simulador |
| 2 | As três estimativas dentro da tolerância, na primeira tentativa | Jogo |
| 3 | Marcou pelo menos 4 dos 6 itens da rubrica | O próprio jogador |

A **rubrica** tem 6 itens fixos por enunciado, um ou dois por etapa. Exemplo para o encurtador: "separei o que o sistema faz do quanto ele aguenta", "percebi que é muito mais leitura que escrita", "pus cache na frente das leituras", "disse o que acontece se o cache cair", "pensei em como gerar o código curto sem colisão" e "disse o que troquei por custo". A estrela 3 depende da honestidade do jogador. Ela vale como reflexão, não como prova, e a tela diz isso.

O resultado mostra a nota de cada etapa, o tempo, o desenho do jogador ao lado do desenho-modelo e o texto dele ao lado da resposta-modelo.

## Os três enunciados

Usam só peças que já existem no simulador, com carga na escala do jogo (como as fases), não números do mundo real.

| Enunciado | O que treina | Peças-chave | Liberado após |
|---|---|---|---|
| Encurtador de links | Leitura muito maior que escrita, cache, réplica | CDN, cache, réplica | Startup |
| Feed de notícias | Trabalho assíncrono, fila, fila morta | Fila, worker, cache | E-commerce |
| Pagamento de pedidos | Consistência, idempotência, falha de região | Banco, fila, réplica entre regiões | Fintech global |

## Como fica no código

- `src/interviews.ts`: `INTERVIEWS`, cada uma `Level & { interview: Interview }`, como `IncidentLevel` em `src/incidents.ts`. `Interview` traz as perguntas e as respostas, as estimativas com a conta, a rubrica, a resposta-modelo e o desenho-modelo.
- Rota `entrevistas` em `src/route.ts`, item na `TopBar`, página `src/InterviewsPage.tsx` e painel `src/InterviewPanel.tsx`.
- Estrelas em `score.ts` com um prefixo próprio (como `INCIDENTE_PREFIX`). Os textos do jogador e o tempo ficam no `localStorage`, por entrevista.
- Em `src/sim/engine.test.ts`, cada entrevista tem um desenho-modelo que passa e um ingênuo que falha, como toda fase.
- Em `src/concepts.ts`, três conceitos novos com seus trade-offs: *requisitos funcionais e não funcionais*, *estimativa de capacidade* e *trade-off*. As respostas às perguntas mudam a carga simulada, então o que o jogador entende nos requisitos muda o que o simulador cobra.

## Entregas (um PR cada)

1. Dados e motor: `interviews.ts` com o encurtador, os testes de referência e ingênuo, e os conceitos.
2. Tela: página, rota, painel com as quatro etapas, cronômetro e resultado.
3. Feed de notícias e pagamento de pedidos.

## Fora desta versão

- Entrevistador de IA e nota automática do texto, que dependem do #128.
- Cronômetro que encerra a entrevista.
- Entrevista no Desafio do dia.

## Perguntas para o dono

1. O modo abre depois da Startup, e cada enunciado libera com a sua empresa. Está bom?
2. A estrela 3 vem da autoavaliação. Ela conta no Perfil como as outras, ou aparece à parte?
3. As perguntas de requisitos são opcionais, até 5. Deixar de perguntar algo essencial (por exemplo, "os links expiram?") deve custar alguma coisa?
