// Smoke test of the production build (#172): serves dist/ the way Vercel does (vite preview + vercelPreview) and opens each screen
// in the system's Chrome. Fails on a page error, a console error (a CSP violation is one), a failed request or a screen without its title.
// Run after `pnpm run build`: `pnpm run smoke`.
import { chromium, type Page } from 'playwright-core'
import { preview } from 'vite'

const SCREENS = ['/', '/carreira', '/livre', '/desafio', '/perfil', '/design', '/oficina']
const PORT = 5194
const WAIT = { timeout: 30_000 }

const server = await preview({ preview: { port: PORT, strictPort: true }, logLevel: 'warn' })
// Uses the installed Chrome (the CI runner has one), so nothing is downloaded.
const browser = await chromium.launch({ channel: 'chrome' })
const problems: string[] = []

const watch = (page: Page) => {
  const at = () => new URL(page.url()).pathname
  page.on('pageerror', (e) => problems.push(`${at()}: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && problems.push(`${at()}: console: ${m.text()}`))
  page.on('requestfailed', (r) => problems.push(`${at()}: ${r.url()} failed (${r.failure()?.errorText})`))
  page.on('response', (r) => r.status() >= 400 && problems.push(`${at()}: ${r.url()} answered ${r.status()}`))
}

try {
  for (const path of SCREENS) {
    const page = await browser.newPage()
    watch(page)
    const started = Date.now()
    await page.goto(`http://localhost:${PORT}${path}`)
    await page.locator('h1').first().waitFor(WAIT)
    await page.waitForLoadState('networkidle', WAIT)
    if (path === '/oficina') {
      // The run goes through the worker (eval, WASM under its own CSP) and PGlite (its .data and .wasm); the starter code fails its tests,
      // so the signal is that the run finishes and the Tabelas group shows up once the database opened.
      await page.getByRole('button', { name: 'Começar do zero' }).first().click(WAIT)
      await page.getByRole('button', { name: 'Rodar testes', exact: true }).click(WAIT)
      await page.locator('.oficina__status', { hasText: 'testes passaram' }).waitFor({ timeout: 60_000 })
      // Banco is a tab under the editor: open it to see the database's tables.
      await page.getByRole('button', { name: 'Banco', exact: true }).click(WAIT)
      await page.getByRole('group', { name: 'Tabelas' }).waitFor({ timeout: 60_000 })
    }
    console.log(`ok ${path} (${Date.now() - started} ms)`)
    await page.close()
  }
} catch (err) {
  problems.push(err instanceof Error ? err.message : String(err))
} finally {
  await browser.close()
  await server.close()
}

if (problems.length) {
  console.error(`Smoke failed:\n${problems.map((p) => `- ${p}`).join('\n')}`)
  process.exit(1)
}
console.log('Smoke passed.')
