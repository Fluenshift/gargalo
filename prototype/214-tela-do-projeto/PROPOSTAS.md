# Tela do projeto da Oficina sem editor (#214, fase 3)

Protótipo descartável: esta branch nunca é mergeada. Duas direções, de 1440 × 900, no estilo Centro de distribuição (`DESIGN.md`), da **tela do projeto** no mesmo momento: curso Lista de tarefas (rascunho do PR #223), entrega 2, logo depois de um envio que passou nos visíveis e falhou num escondido (RN-1, título só com espaços). As duas seguem a decisão do dono: o briefing ocupa a coluna principal; kit, passos, envio e resultado ficam à direita ou embaixo.

| Direção | Arquivo | Ideia |
|---|---|---|
| A. Mesa de conferência | `a-mesa-de-conferencia.html` | A coluna da direita é o roteiro em ordem: 1 baixar o kit, 2 os passos da entrega (o atual em amarelo), 3 enviar, e o resultado como uma etiqueta de despacho com estrelas e a falha citando a regra e o passo. Entregas são uma barra de progresso no cabeçalho. |
| B. Doca e esteira | `b-doca-e-esteira.html` | As entregas são docas no topo (como a faixa da fase). À direita, só o passo atual ("Faça agora") e uma área grande para soltar o envio. Embaixo do briefing, a conferência é uma esteira: cada teste é um pacote; os escondidos são caixas lacradas e o que falhou cai da esteira. |

As imagens estão em `screenshots/`.

Para ver no navegador:

```sh
python3 -m http.server 5214 --bind 127.0.0.1 --directory prototype/214-tela-do-projeto
```

e abra http://127.0.0.1:5214/a-mesa-de-conferencia.html (ou a outra).

## Regra

As propostas só crescem: uma variação nova entra ao lado das outras, e ninguém apaga nem reescreve uma proposta que já está aqui.
