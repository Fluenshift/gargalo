// "Baixar projeto": the player's project as a Bun project that runs outside the browser (bun install, bun run test, bun start).
// Pure: files in, files out. The zip is zip.ts; the download is the page's.

import { dependencies as GAME } from '../../../package.json'
import type { Results } from '../../score'
import LOJA from './receptor.ts?raw'
import { BANCO, COMPOSE, conferir, ENV_EXAMPLE, GITIGNORE, MIGRAR, SERVIDOR, SUPORTE, TSCONFIG, TSCONFIG_BUN, TSCONFIG_SRC } from './exportarFontes'
import { PACKAGES } from './modules'
import { stringify, type OpenApiDoc } from './openapi'
import type { Project } from './project'
import { resumeStage, stagePassed, stageResultId, type ProjectCourse, type Stage } from './stage'

export interface ExportContext {
  /** The project's name in the list. */
  name: string
  course: ProjectCourse
  /** Saved results (`gargalo:results`): which stages were passed, and with how many stars. */
  results: Results
  openapi: OpenApiDoc
  /** The stage the kit is for (its index); by default the one the player resumes at. */
  stage?: number
}

/** Where the generated runtime lives; under `src/infra/` so it can't collide with the player's `src/db/` folder. */
const INFRA = 'src/infra'

/** Versions of the kit's database and of what the stages' code imports: the game's own, read from its package.json, so the kit's
 *  tests run the code the game checks with. */
const VERSIONS: Record<string, string> = { '@electric-sql/pglite': GAME['@electric-sql/pglite'], hono: GAME.hono, zod: GAME.zod }

/** Packages the player's files import (not relative, not node:). */
export function importedPackages(files: Record<string, string>): string[] {
  const found = new Set<string>()
  for (const code of Object.values(files))
    for (const m of code.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"./][^'"]*)['"]/g)) {
      if (m[1].startsWith('node:')) continue
      const parts = m[1].split('/')
      found.add(m[1].startsWith('@') ? parts.slice(0, 2).join('/') : parts[0])
    }
  return [...found].sort()
}

export const slugOf = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'projeto-gargalo'

const sorted = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)))

function packageJson(project: Project, slug: string): string {
  const dependencies: Record<string, string> = { '@electric-sql/pglite': VERSIONS['@electric-sql/pglite'], hono: VERSIONS.hono, pg: '^8.23.1' }
  for (const p of importedPackages(project.files)) dependencies[p] ??= VERSIONS[p] ?? 'latest'
  const pkg = {
    name: slug,
    version: '1.0.0',
    private: true,
    type: 'module',
    // PGlite takes a few seconds to start and each test file opens one, hence the long timeout.
    scripts: {
      start: 'bun src/infra/servidor.ts',
      dev: 'bun --watch src/infra/servidor.ts',
      migrar: 'bun src/infra/migrar.ts',
      banco: 'docker compose up -d',
      conferir: 'bun src/infra/conferir.ts',
      pretest: 'bun src/infra/conferir.ts',
      test: 'bun test --timeout 60000 tests/etapa',
      'test:historico': 'bun test --timeout 60000 tests/historico',
    },
    dependencies: sorted(dependencies),
    devDependencies: sorted({ '@types/bun': '^1.4.5', '@types/pg': '^8.23.1', typescript: '~7.0.2' }),
  }
  return JSON.stringify(pkg, null, 2) + '\n'
}

/** The current stage's tests are the kit's (`tests/`), failing until the stage is done; passed ones, which later stages may have changed (auth on routes that were open), go in `tests/historico/`. */
function stageTest(index: number, stage: Stage, current: boolean): [string, string] {
  const path = `tests/${current ? '' : 'historico/'}etapa-${String(index + 1).padStart(2, '0')}-${stage.id}.test.ts`
  const up = current ? '..' : '../..'
  return [
    path,
    `import { afterAll, beforeAll, beforeEach, describe, it } from 'bun:test'
import type { Banco } from '${up}/src/infra/banco'
import { abrirBanco, preparar, rodar, type Caso } from '${current ? '.' : '..'}/suporte'

const SEED: string | undefined = ${JSON.stringify(stage.seed)}

const casos: Caso[] = ${JSON.stringify(stage.tests, null, 2)}

let banco: Banco
beforeAll(async () => {
  banco = await abrirBanco()
})
afterAll(() => banco.close())
beforeEach(() => preparar(banco, SEED))

describe(${JSON.stringify(`Etapa ${index + 1}: ${stage.title}`)}, () => {
  for (const caso of casos) it(caso.name, () => rodar(banco, caso))
})
`,
  ]
}

function readme(project: Project, ctx: ExportContext, done: Stage[], current: Stage): string {
  const operations = Object.entries(ctx.openapi.paths).flatMap(([path, methods]) => Object.keys(methods).map((m) => `- \`${m.toUpperCase()} ${path}\``))
  const stars = (s: Stage) => ctx.results[stageResultId(ctx.course.id, s.id)]?.stars ?? 0
  return [
    `# ${ctx.name}`,
    '',
    `Projeto do curso "${ctx.course.title}" do [Gargalo](https://github.com/Fluenshift/gargalo), escrito em ${project.framework === 'hono' ? 'Hono' : 'fetch puro'} com Postgres.`,
    '',
    '## O que a API faz',
    '',
    ...(operations.length ? operations : ['_Nenhuma rota registrada no openapi.json ainda._']),
    '',
    'O contrato completo está em `openapi.json`.',
    '',
    '## Etapas concluídas',
    '',
    ...(done.length ? done.map((s) => `- ${s.title} (${stars(s)} de 3 estrelas)`) : ['_Nenhuma etapa concluída ainda._']),
    '',
    '## Como rodar',
    '',
    'Precisa do [Bun](https://bun.sh/docs/installation) 1.2 ou mais novo. Depois de `bun install`, são dois jeitos.',
    '',
    'Com Docker (Postgres de verdade):',
    '',
    '```sh',
    'bun run banco',
    'export DATABASE_URL=postgres://gargalo:gargalo@localhost:5432/gargalo',
    'bun start',
    '```',
    '',
    'Sem Docker (PGlite, Postgres em WASM, gravado em `./.dados`):',
    '',
    '```sh',
    'bun start',
    '```',
    '',
    'As migrações em `migrations/` rodam sozinhas ao iniciar; `bun run migrar` roda só elas. A API fica em http://localhost:3000. As variáveis estão em `.env.example`.',
    '',
    '## Testes',
    '',
    `Os testes de aceitação da etapa atual, "${current.title}", ficam em \`tests/\` e rodam num Postgres em memória (PGlite), sem Docker. Eles falham até a etapa estar pronta; quando passarem, envie a pasta no Gargalo, que confere de novo:`,
    '',
    '```sh',
    'bun run test',
    '```',
    '',
    'Antes dos testes, `bun run conferir` aponta, com arquivo e linha, todo import que o Gargalo não aceita.',
    '',
    'Os das etapas concluídas ficam em `tests/historico/` (`bun run test:historico`). Etapas novas podem mudar o que as antigas testavam (a autenticação, por exemplo, fecha rotas que antes eram abertas), então alguns deles podem falhar por isso, não por defeito.',
    '',
    '## Publicar no GitHub',
    '',
    'O Gargalo não mexe na sua conta do GitHub: você cria o repositório e sobe o código pelo terminal, dentro desta pasta.',
    '',
    '1. Em https://github.com/new, crie um repositório **vazio**: dê o nome, escolha Público ou Privado e **não** marque README, .gitignore nem licença (este projeto já tem). Veja [Criar um repositório](https://docs.github.com/pt/repositories/creating-and-managing-repositories/creating-a-new-repository).',
    '2. Se é a primeira vez que você usa o Git neste computador, diga a ele seu nome e email, que vão em cada commit ([docs](https://git-scm.com/book/pt-br/v2/Primeiros-Passos-Configura%c3%a7%c3%a3o-inicial-do-Git)):',
    '',
    '```sh',
    'git config --global user.name "Seu nome"',
    'git config --global user.email "voce@exemplo.com"',
    '```',
    '',
    'O email fica público no histórico de um repositório público. Para não expor o seu, use o endereço `noreply` que o GitHub mostra em Settings > Emails; se lá estiver marcado para bloquear pushes que expõem seu email, o push só passa com ele ([docs](https://docs.github.com/pt/account-and-profile/how-tos/email-preferences/setting-your-commit-email-address)).',
    '',
    '3. Rode os comandos, trocando `<seu-usuario>` e `<nome-do-repo>` pelos do repositório que você criou:',
    '',
    '```sh',
    'git init',
    'git add .',
    'git commit -m "Primeira versão"',
    'git branch -M main',
    'git remote add origin https://github.com/<seu-usuario>/<nome-do-repo>.git',
    'git push -u origin main',
    '```',
    '',
    '- `git init` transforma esta pasta num repositório Git ([docs](https://git-scm.com/book/pt-br/v2/Fundamentos-do-Git-Obtendo-um-Reposit%c3%b3rio-Git)).',
    '- `git add .` separa todos os arquivos para o próximo commit; o `.gitignore` deixa de fora `node_modules` e `.dados` ([docs](https://git-scm.com/book/pt-br/v2/Fundamentos-do-Git-Gravando-Altera%c3%a7%c3%b5es-no-Reposit%c3%b3rio)).',
    '- `git commit` grava essa primeira versão no histórico, com a mensagem entre aspas ([docs](https://git-scm.com/book/pt-br/v2/Fundamentos-do-Git-Gravando-Altera%c3%a7%c3%b5es-no-Reposit%c3%b3rio)).',
    '- `git branch -M main` dá à branch o nome `main`, que o GitHub espera ([docs](https://docs.github.com/pt/get-started/git-basics/managing-remote-repositories)).',
    '- `git remote add origin` diz ao Git qual é o endereço do repositório no GitHub ([docs](https://docs.github.com/pt/get-started/git-basics/managing-remote-repositories)).',
    '- `git push -u origin main` envia o commit para o GitHub; o terminal pede seu login do GitHub na primeira vez ([docs](https://docs.github.com/pt/get-started/using-git/pushing-commits-to-a-remote-repository)). O GitHub recusa a senha da conta: no Git for Windows, o Git Credential Manager abre o login no navegador; nos outros, use um token de acesso pessoal no lugar da senha ([criar um token](https://docs.github.com/pt/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)). O GitHub mostra o token uma vez só, e sem um gerenciador de credenciais o Git pede de novo a cada push ([guardar o login](https://docs.github.com/pt/get-started/git-basics/caching-your-github-credentials-in-git)).',
    '',
  ].join('\n')
}

/** The project's files plus everything it needs to run outside the browser, by path. */
export function exportFiles(project: Project, ctx: ExportContext): Record<string, string> {
  const slug = slugOf(ctx.name)
  const done = ctx.course.stages.filter((s) => stagePassed(ctx.results, ctx.course.id, s.id))
  const current = ctx.course.stages[ctx.stage ?? resumeStage(ctx.course, ctx.results)]
  const tests = Object.fromEntries(ctx.course.stages.flatMap((s, i) => (s === current || done.includes(s) ? [stageTest(i, s, s === current)] : [])))
  return {
    ...project.files,
    [`${INFRA}/banco.ts`]: BANCO,
    [`${INFRA}/conferir.ts`]: conferir(Object.keys(PACKAGES)),
    [`${INFRA}/loja.ts`]: LOJA,
    [`${INFRA}/migrar.ts`]: MIGRAR,
    [`${INFRA}/servidor.ts`]: SERVIDOR,
    'package.json': packageJson(project, slug),
    'tsconfig.json': TSCONFIG,
    'tsconfig.src.json': TSCONFIG_SRC,
    'tsconfig.bun.json': TSCONFIG_BUN,
    'docker-compose.yml': COMPOSE,
    '.env.example': ENV_EXAMPLE,
    '.gitignore': GITIGNORE,
    'tests/suporte.ts': SUPORTE,
    ...tests,
    'openapi.json': stringify(ctx.openapi) + '\n',
    'README.md': readme(project, ctx, done, current),
  }
}
