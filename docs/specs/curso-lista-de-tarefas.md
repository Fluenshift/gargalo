# Curso: Lista de tarefas (#214, fase 4)

Status: **rascunho para o dono aprovar**. É o primeiro produto da Oficina como especificação (`docs/specs/oficina-na-ide.md`, decisões 5, 6, 7 e 9). Nada daqui vira código antes da aprovação. As perguntas abertas estão no fim.

O jogador é iniciante (`PRODUCT.md`): este curso ensina a ler um briefing e construir um CRUD com banco, validação e dono, um conceito novo por entrega. JWT, paginação por cursor e idempotência ficam para os produtos seguintes.

## Briefing

> **Cliente:** uma escola quer um app de tarefas para os alunos. O app (web e celular) já existe; falta a API. Cada aluno vê só as próprias tarefas.

### Regras de negócio

- **RN-1.** Uma tarefa tem título obrigatório, de 1 a 120 caracteres depois de tirar os espaços das pontas.
- **RN-2.** Uma tarefa nasce pendente (`concluida: false`) e guarda quando foi criada.
- **RN-3.** Pedir, editar ou apagar uma tarefa que não existe responde 404. Um id que não é número também é 404, nunca 500.
- **RN-4.** Toda requisição diz quem é o aluno no cabeçalho `X-Aluno`. Sem ele, 401.
- **RN-5.** Um aluno só vê, edita e apaga as próprias tarefas. A tarefa de outro aluno responde 404, como se não existisse (403 contaria que ela existe).
- **RN-6.** Concluir uma tarefa já concluída não é erro: responde a tarefa como está.
- **RN-7.** A lista vem da mais nova para a mais antiga e aceita filtrar por `concluida=true|false`.
- **RN-8.** Ao concluir uma tarefa, a API avisa o app da escola (entrega 6).

### Contrato

Erros respondem `application/problem+json` com `title` e `status` (entrada *problem+json*). Todo endpoint, a partir da entrega 5, exige `X-Aluno`.

| Endpoint | Entrada | Saída | Erros |
|---|---|---|---|
| `GET /saude` | – | 200 `{ "status": "ok" }` | – |
| `POST /tarefas` | `{ "titulo": "Estudar SQL" }` | 201 `{ "id": 1, "titulo": "Estudar SQL", "concluida": false, "criadaEm": "2026-…" }` | 400 (RN-1), 401 (RN-4) |
| `GET /tarefas?concluida=false` | – | 200 `[tarefa, …]` (RN-7) | 400 se `concluida` não for `true` nem `false` |
| `GET /tarefas/:id` | – | 200 `tarefa` | 404 (RN-3, RN-5) |
| `PATCH /tarefas/:id` | `{ "titulo"?: …, "concluida"?: true }` | 200 `tarefa` | 400 (RN-1, corpo vazio), 404 |
| `DELETE /tarefas/:id` | – | 204 | 404 |

### Entregas

| # | Entrega | O que o jogador constrói | Documentação nova |
|---|---|---|---|
| 1 | A API responde | `src/index.ts` com o app e `GET /saude`, que roda `SELECT 1` no banco | *Rota*, *Env*, *db.query* |
| 2 | Criar e listar | `migrations/001_tarefas.sql`; `POST /tarefas` e `GET /tarefas` (RN-1, RN-2, RN-7 sem filtro) | *Migração*, *INSERT … RETURNING*, *Status 201* |
| 3 | Uma tarefa | `GET`, `PATCH` e `DELETE /tarefas/:id` (RN-3, RN-6) | *Parâmetro de rota*, *Consulta parametrizada*, *204* |
| 4 | Validar a entrada | `src/validacao.ts` com zod; erros em problem+json; filtro `concluida` (RN-1, RN-7) | *zod*, *problem+json*, *Query string* |
| 5 | Cada aluno, suas tarefas | coluna `aluno` (`migrations/002_aluno.sql`); `X-Aluno` em todo endpoint (RN-4, RN-5); as consultas saem de `src/index.ts` para `src/tarefas/repositorio.ts`, atrás da interface `RepositorioDeTarefas` | *Cabeçalho*, *401 x 403 x 404*, *Repositório*, *Interface* |
| 6 | Avisar ao concluir | `src/avisos.ts` com a interface `Avisador` e a implementação que faz `POST` no webhook da escola (`env.fetch`) quando uma tarefa é concluída (RN-8) | *Injeção de dependência*, *Webhook* |

### Passos (exemplo, entrega 2)

No formato da decisão 6: o que construir, em que arquivo, qual regra, onde ler.

1. Crie `migrations/001_tarefas.sql` com a tabela `tarefas`: `id` serial, `titulo` texto obrigatório, `concluida` booleano que começa falso, `criada_em` com o horário de agora (RN-2). Veja *Migração* e *Valor padrão*. Envie: o juiz confere que a tabela existe.
2. Em `src/index.ts`, crie `POST /tarefas`: leia `titulo` do corpo, grave com `INSERT … RETURNING` e responda 201 com a tarefa. Veja *INSERT … RETURNING*. Envie: o juiz cria "Estudar SQL" e espera 201.
3. Responda 400 quando o título vier vazio ou só com espaços (RN-1). Veja *Status 400*. Envie.
4. Crie `GET /tarefas`, da mais nova para a mais antiga (RN-7). Veja *ORDER BY*. Envie: a entrega fica pronta quando os testes visíveis passam.

Checks: `file` (a migração existe e cria `tarefas`) e `request` (os de cada passo), como hoje.

## Estrelas

### ★ Testes visíveis

Os do kit (`npm test`), um por linha do contrato da entrega: o caminho feliz e o erro principal de cada regra.

### ★★ Testes escondidos

Só no juiz. Cada falha cita a regra e o passo onde ela entra.

| Entrega | Caso escondido | Regra |
|---|---|---|
| 2 | título só com espaços; título com 121 caracteres; corpo que não é JSON | RN-1 |
| 2 | `criadaEm` vem do banco, não do corpo enviado | RN-2 |
| 3 | `GET /tarefas/abc` responde 404, não 500 | RN-3 |
| 3 | `PATCH` com `concluida: true` duas vezes responde 200 as duas | RN-6 |
| 4 | `PATCH` com corpo `{}` responde 400; `?concluida=talvez` responde 400 | RN-1, RN-7 |
| 5 | o aluno B lê, edita e apaga a tarefa do aluno A: 404 nas três, e a tarefa de A continua lá | RN-5 |
| 5 | `GET /tarefas` do aluno B não traz nenhuma tarefa de A | RN-5 |
| 6 | concluir uma tarefa já concluída não avisa de novo | RN-6, RN-8 |

### ★★★ Mudança de requisito (entrega 6)

> **A escola mudou de ideia:** além do webhook, os avisos vão para o e-mail do aluno. E a equipe dela quer testar a API sem banco.

O teste do juiz monta o app com as próprias implementações, `criarApp({ tarefas, avisador })`: um `RepositorioDeTarefas` em memória e um `Avisador` que só anota o que recebeu. Passa quando as rotas usam as interfaces das entregas 5 e 6, sem `env.db` nem `env.fetch` direto nelas. O código que chama o banco dentro da rota passa nos visíveis e nos escondidos, mas não aqui: é a dependência concreta onde cabia interface (decisão 10), aprendida pela falha.

## Referência e código ingênuo

Para cada entrega, nos dois frameworks (Hono e fetch), como pede o `CLAUDE.md`:

- **Referência**: 3 estrelas.
- **Ingênuo** que falha: entrega 2 aceita título vazio; entrega 3 responde 500 a `abc`; entrega 5 filtra por aluno só no `GET /tarefas` (vaza no `GET /tarefas/:id`); entrega 6 chama `env.fetch` dentro da rota.

## Perguntas para o dono

1. **Identidade (RN-4):** cabeçalho `X-Aluno` simples, sem senha, porque login e JWT têm curso próprio. Serve, ou o curso já deve ter cadastro e senha?
2. **Erros:** problem+json desde a entrega 4 (antes disso, só o status), ou `{ "erro": "…" }`, mais simples, e problem+json fica para a loja?
3. **Mudança de requisito:** pede que `src/index.ts` exporte `criarApp(deps)` além do `export default`. Isso entra no runtime do juiz (hoje ele só lê o `export default`). Ok o curso pedir essa forma desde a entrega 5?
4. **Tamanho:** 6 entregas. Cortar a 6 (avisos) e levar a mudança de requisito para a 5 (só o repositório em memória)?
