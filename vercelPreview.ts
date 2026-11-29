import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'

type Rule = { source: string; destination?: string; headers?: { key: string; value: string }[] }
type Config = { trailingSlash?: boolean; rewrites?: Rule[]; headers?: Rule[] }

// shortcut: each source is read as the JS regex ^source$, which covers vercel.json today but not every path-to-regexp form; upgrade if a source stops matching.
export const matches = (source: string, path: string) => new RegExp(`^${source}$`).test(path)

// What Vercel would answer for a path: a redirect, or the (possibly rewritten) path with its headers.
export function resolve(config: Config, url: string) {
  const [path, query = ''] = url.split('?')
  const q = query && `?${query}`
  if (config.trailingSlash === false && path.length > 1 && path.endsWith('/')) {
    return { redirect: path.slice(0, -1) + q }
  }
  const headers = (config.headers ?? []).filter((r) => matches(r.source, path)).flatMap((r) => r.headers ?? [])
  if (path.endsWith('.wasm')) headers.push({ key: 'Content-Type', value: 'application/wasm' })
  const rewrite = (config.rewrites ?? []).find((r) => matches(r.source, path))
  return { url: rewrite?.destination ? rewrite.destination + q : url, headers }
}

// Makes `vite preview` serve dist/ the way Vercel does, so the CSP and routes can be checked before a deploy.
export function vercelPreview(file = 'vercel.json'): Plugin {
  return {
    name: 'vercel-preview',
    configurePreviewServer(server) {
      const config: Config = JSON.parse(readFileSync(file, 'utf8'))
      server.middlewares.use((req, res, next) => {
        const out = resolve(config, req.url ?? '/')
        if ('redirect' in out) {
          res.writeHead(308, { Location: out.redirect }).end()
          return
        }
        for (const { key, value } of out.headers) res.setHeader(key, value)
        req.url = out.url
        next()
      })
    },
  }
}
