import { describe, expect, it } from 'vitest'
import { docsFor } from './docs'

const HOSTS = ['hono.dev', 'expressjs.com', 'developer.mozilla.org', 'www.postgresql.org', 'zod.dev', 'www.rfc-editor.org', 'docs.github.com']

describe('official docs links', () => {
  for (const framework of ['hono', 'fetch'] as const) {
    it(`${framework}: every url is https on an allowlisted host`, () => {
      const urls = docsFor(framework)
        .flatMap((s) => s.entries)
        .flatMap((e) => (e.url ? [e.url] : []))
      expect(urls.length).toBeGreaterThan(0)
      for (const u of urls) {
        const { protocol, host } = new URL(u)
        expect([protocol, HOSTS.includes(host)], u).toEqual(['https:', true])
      }
    })
  }
})

describe('Hono to Express section', () => {
  for (const framework of ['hono', 'fetch'] as const) {
    it(`${framework}: includes "Do Hono para o Express"`, () => {
      expect(docsFor(framework).map((s) => s.title)).toContain('Do Hono para o Express')
      const erro = docsFor(framework)
        .flatMap((s) => s.entries)
        .find((e) => e.id === 'express-erro')
      expect(erro?.text).toContain('Express 4')
      expect(erro?.code).toContain('next(err)')
    })
  }
})
