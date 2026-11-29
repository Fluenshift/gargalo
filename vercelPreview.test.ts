import { describe, expect, it } from 'vitest'
import { matches, resolve } from './vercelPreview.ts'

const config = {
  trailingSlash: false,
  rewrites: [{ source: '/oficina/(.*)', destination: '/index.html' }],
  headers: [
    { source: '/((?!assets/worker-).*)', headers: [{ key: 'X-A', value: 'page' }] },
    { source: '/assets/worker-(.*)', headers: [{ key: 'X-A', value: 'worker' }] },
  ],
}

describe('vercelPreview', () => {
  it('matches the whole path, not a prefix', () => {
    expect(matches('/carreira', '/carreira')).toBe(true)
    expect(matches('/carreira', '/carreira/x')).toBe(false)
  })

  it('redirects a trailing slash and keeps the query', () => {
    expect(resolve(config, '/carreira/?a=1')).toEqual({ redirect: '/carreira?a=1' })
    expect(resolve(config, '/')).toHaveProperty('url', '/')
  })

  it('picks headers by source and rewrites to index.html', () => {
    expect(resolve(config, '/oficina/x')).toEqual({ url: '/index.html', headers: [{ key: 'X-A', value: 'page' }] })
    expect(resolve(config, '/assets/worker-1.js').headers).toEqual([{ key: 'X-A', value: 'worker' }])
  })

  it('serves wasm with its type', () => {
    expect(resolve(config, '/assets/a.wasm').headers).toContainEqual({ key: 'Content-Type', value: 'application/wasm' })
  })
})
