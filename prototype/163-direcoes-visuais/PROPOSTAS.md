# Propostas visuais do gargalo (#163)

Protótipo descartável: esta branch nunca é mergeada. Cada proposta é um HTML sozinho, de 1440 × 900, da **tela da fase** no mesmo momento: fase 3 da Startup, "O banco não aguenta", logo depois de uma simulação que falhou (o banco recebe 1.620 req/s e aguenta 1.000).

| Proposta | Arquivo | Ideia |
|---|---|---|
| Tabuleiro | `tabuleiro.html` | A fase é uma trilha de casas com peão; cores de jogo de tabuleiro, uma faixa por empresa |
| Centro de distribuição | `distribuicao.html` | Conexões são esteiras; os pacotes empilham na frente do gargalo |
| Padrão da categoria | `padrao.html` | O visual limpo de app de aprendizado, para comparar |
| Centro de distribuição com docas | `distribuicao-docas.html` | A B com a faixa de progresso do Tabuleiro, desenhada em vez de escrita: as fases da empresa são docas, os passos da fase ficam numa esteira, e o texto aparece ao passar o mouse |
| Centro de distribuição, etiqueta | `distribuicao-etiqueta.html` | Sem faixa nova: empresa, docas e passos entram no topo da etiqueta de despacho, e o canvas fica com a altura toda |
| Centro de distribuição, foco | `distribuicao-foco.html` | Dentro da fase, a barra preta troca o menu por "Carreira", docas e passos, só com ícones; o nome e o estado de cada um aparecem ao passar o mouse |
| Centro de distribuição nas cores de hoje | `distribuicao-cores-atuais.html` | A de docas sem o amarelo e preto: papel frio, cobalto só na ação principal e as cores de carga do jogo atual |

As imagens estão em `screenshots/`, junto com as telas atuais (`atual-fase.png`, `atual-carreira.png`).

Para ver no navegador:

```sh
python3 -m http.server 5163 --bind 127.0.0.1 --directory prototype/163-direcoes-visuais
```

e abra http://127.0.0.1:5163/tabuleiro.html (ou os outros arquivos).

## Regra

As propostas só crescem: uma proposta ou variação nova entra ao lado das outras, e ninguém apaga nem reescreve uma proposta que já está aqui.
