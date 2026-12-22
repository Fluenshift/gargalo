# Textos que afirmam um fato sobre a fase

Levantamento do #321. Cada texto do jogo que diz algo verificável sobre uma fase, de onde o fato vem e o que o confere. Quando um texto novo afirma um fato, entra aqui.

| Texto | Onde mora | De onde vem o fato | Conferência |
|---|---|---|---|
| "Cada fase começa com o desenho vazio" | `src/App.tsx` (`play.opening`) | `startArchitecture(stage)` tem só os usuários (`careerPlay`, #312) | `design.test.ts`, todas as fases |
| Dica de saturação: req/s, capacidade, "carga desigual", regra dos 280 | `src/sim/debrief.ts` (`saturationHints`) | Os `ticks` da rodada e `instanceCapacity` (#313, #314) | `debrief.test.ts`; `levelTexts.test.ts` roda a dica em todas as fases e barra carga maior que a enviada |
| Linha do tempo e gargalo do resultado | `src/sim/debrief.ts` | Os `ticks` | `debrief.test.ts` |
| "Por quê?" dos medidores e replay da queda | `src/sim/explain.ts`, `src/sim/replay.ts` | Os `ticks` | `explain.test.ts`, `replay.test.ts` |
| Briefing: req/s, $ e ms | `src/levels.ts`, `src/incidents.ts` (texto escrito à mão) | Tráfego, bot, orçamento, peças e regiões da própria fase | `levelTexts.test.ts`: cada número citado tem de existir na fase |
| Briefing: porcentagens, nomes de peças e o que a fase "pede" | idem | Mistura de tráfego e `tweaks` da fase | Sem conferência automática: texto escrito à mão, revisar junto com a fase |
| Descrição curta de cada peça e cartão (`SPECS.description`, `CONCEPTS`) | `src/sim/model.ts`, `src/concepts.ts` | `SPECS`; os números do cartão vêm de lá | `concepts.test.ts` |

Regra: frase nova sobre uma fase ("cada fase…", "sempre…", "falta N") traz o número de um valor calculado pelo motor, e o teste correspondente. Sem número do motor por trás, a frase não entra.
