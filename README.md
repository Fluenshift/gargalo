# gargalo

Jogo de backend e system design. Na carreira, monte uma arquitetura (CDN, load balancer, servidores, cache, banco) e veja se ela aguenta o tráfego e as falhas de cada fase. A pontuação usa disponibilidade, latência p99 e custo mensal.

[![Um servidor só engasga com 900 req/s; com load balancer e 4 servidores a fase passa](docs/media/demo.gif)](https://gargalo-one.vercel.app)

Jogue em [gargalo-one.vercel.app](https://gargalo-one.vercel.app).

## Rodar

Precisa do Node 24 e do [pnpm](https://pnpm.io/installation) 12. Com outra versão instalada, o pnpm troca sozinho para a fixada no `package.json`. Quem usa o [mise](https://mise.jdx.dev) instala essa versão com `mise install`.

```bash
pnpm install
pnpm dev       # http://localhost:5173
pnpm test      # testes do motor de simulação
pnpm fmt       # formata o código (oxfmt)
```

## Como a simulação funciona

Cada segundo simulado tem duas passadas (`src/sim/engine.ts`):

1. **Fluxo:** o tráfego de cada tipo de requisição (estático, leitura, escrita) percorre o grafo em ordem topológica. Cada componente descarta o que passa da capacidade, responde o que é dele (o cache responde 85% das leituras, por exemplo) e divide o resto entre os destinos. Load balancers ignoram servidores fora do ar.
2. **Amostragem:** requisições individuais percorrem o mesmo caminho e acumulam latência em cada componente: o tempo base mais uma espera exponencial que cresce com a utilização, como numa fila M/M/1. O p99 sai dessas amostras.

Os componentes estão em `src/sim/model.ts` e as fases em `src/levels.ts`. Cada fase tem nos testes uma solução de referência que passa e uma ingênua que falha.
