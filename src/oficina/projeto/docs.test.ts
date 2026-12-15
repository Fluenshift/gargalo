import { describe, expect, it } from 'vitest'
import { ALL_COURSES } from './courses'
import { docsFor } from './docs'
import { stepFor } from './stage'

const HOSTS = [
  'hono.dev',
  'learn.openapis.org',
  'martinfowler.com',
  'expressjs.com',
  'developer.mozilla.org',
  'www.postgresql.org',
  'zod.dev',
  'www.rfc-editor.org',
  'docs.github.com',
  'bun.sh',
  'www.typescriptlang.org',
  'code.visualstudio.com',
]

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

// #233: a step shows only official pages, so every "Ver na documentação" id must have one.
describe('steps point to official docs only', () => {
  for (const framework of ['hono', 'fetch'] as const) {
    it(`${framework}: every step docs id has a url`, () => {
      const url = new Map(docsFor(framework).flatMap((s) => s.entries.map((e) => [e.id, e.url])))
      const missing = ALL_COURSES.flatMap((c) =>
        c.stages.flatMap((st) =>
          (st.steps ?? []).flatMap((s) => (stepFor(s, framework).docs ?? []).filter((id) => !url.get(id)).map((id) => `${c.id}/${st.id}/${s.title} → ${id}`)),
        ),
      )
      expect(missing).toEqual([])
    })

    // #271: a rule links its new term the same way, and the contract's Endpoint header links to 'endpoint'.
    it(`${framework}: every rule link and the contract header have a url`, () => {
      const url = new Map(docsFor(framework).flatMap((s) => s.entries.map((e) => [e.id, e.url])))
      const ids = ALL_COURSES.flatMap((c) => c.stages.flatMap((st) => (st.rules ?? []).flatMap((r) => [...r.matchAll(/\]\(([\w-]+)\)/g)].map((m) => m[1]))))
      expect(ids).toContain('status-200')
      expect([...ids, 'endpoint'].filter((id) => !url.get(id))).toEqual([])
    })
  }
})
