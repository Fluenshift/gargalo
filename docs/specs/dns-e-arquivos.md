# DNS com TTL, sistema de arquivos em rede e função serverless (#208)

Status: implementada em 2026-12-03, a partir das notas da #208.

## Por quê

O DNS aparece hoje só como peça da Fintech, e o failover dele é instantâneo: quando uma região cai, todo mundo vai para a próxima no mesmo segundo. Na vida real cada resolvedor guarda a resposta pelo **TTL**, e quem perguntou há pouco continua indo para o endereço morto até a resposta vencer. Esse é o conceito que falta: o DNS é o primeiro salto de toda requisição, e o TTL decide quanto tempo um failover leva.

Também falta onde guardar arquivo além do armazenamento de objetos. O iniciante precisa ver os três jeitos e quando usar cada um: o disco da própria máquina (some quando ela troca), o **sistema de arquivos em rede** (NFS, como o EFS da AWS: uma pasta montada em várias máquinas ao mesmo tempo) e o **armazenamento de objetos** (S3: barato, fala HTTP, a CDN busca nele). E o caso que pede o sistema de arquivos em rede: a **função serverless** (Lambda), que não tem disco que dure e escala sozinha.

## Decisões

| # | Decisão | Escolha |
|---|---|---|
| 1 | TTL do DNS | Configuração da peça DNS no inspetor: 300 s, 60 s (padrão) ou 5 s. Quando um alvo cai, a parte dos usuários que ele atendia continua indo até ele e decai em linha reta até zero ao fim do TTL. TTL menor custa mais por mês (mais consultas): $30, $40, $70. |
| 2 | DNS desde o começo | A primeira fase cita o DNS no briefing (o nome do site aponta para o servidor), ligando ao glossário. Entradas novas no glossário: TTL, serverless, partida a frio, NFS e armazenamento de objetos. |
| 3 | Fechamento do mês | A queda de São Paulo continua dos 20 aos 35 s; a meta de disponibilidade cai de 98,5% para 96,5%, que o desenho de referência só alcança com TTL de 5 s (perto de 97%; com 60 s, perto de 87%). O briefing diz que o DNS guarda respostas pelo TTL. |
| 4 | Sistema de arquivos em rede | Peça nova `files`: latência 3 ms, 3.000 ops/s, $60. Responde arquivos (`static`) e gravações de arquivo (`write`). Servidor e função se ligam a ela; a CDN não (NFS não é HTTP). |
| 5 | Função serverless | Peça nova `function`: 10.000 req/s de limite de concorrência, 25 ms, sem custo fixo, cobra por milhão de requisições. Quem chega acima do que estava aquecido no segundo anterior paga partida a frio (300 ms). Liga-se a cache, banco, fila, tópico, sistema de arquivos e armazenamento de objetos. |
| 6 | Custo por uso | Campo genérico `costPerMillion` no `Spec`: o custo do mês soma o fixo e o uso medido na simulação (média de req/s × segundos do mês). Antes de rodar, a peça mostra "por uso". |
| 7 | Fase nova | Streaming, antes do chefão: "Legendas automáticas". Picos de pedidos de legenda; o modelo de fala de 2 GB fica num disco. Servidores fixos estouram o orçamento no pico; a função escala; lendo o modelo do armazenamento de objetos cada chamada baixa 2 GB, lendo do sistema de arquivos em rede não. |

## Fora de escopo

Disco local que some ao escalar, roteamento DNS ponderado ou por latência, armazenamento em bloco (EBS).

## Pronto quando

- `src/sim/engine.test.ts`: TTL curto perde menos que TTL longo numa queda de região; a função paga partida a frio no pico e não depois; o custo da função cresce com o tráfego. Toda fase mantém referência passando e ingênuo falhando, nas sementes 1 a 20 para as fases mexidas.
- As duas peças têm ícone, conceito em `src/concepts.ts`, entram na lista de peças e destravam no Streaming.
- O TTL aparece no inspetor do DNS, é salvo no desenho e no link de compartilhamento.
- Gate do CLAUDE.md verde e verify-ui na fase nova e no inspetor do DNS.
