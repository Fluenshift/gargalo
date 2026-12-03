import { describe, expect, it } from 'vitest'
import { CARGAS, routeCosts, runRoutes } from './carga'
import type { Sent } from './http'

const sent = (method: Sent['method'], path: string, status: number | undefined, queries: number, rowsRead = queries * 10, handlerMs = 2): Sent => ({
  method,
  path,
  headers: '',
  body: '',
  status,
  ms: 5,
  at: 0,
  metrics: { queries, rowsRead, handlerMs },
})
const [comum, pico, blackFriday] = CARGAS

describe('routeCosts', () => {
  it('groups requests under their route, keeps the newest cost, and skips 404s, failures and requests without a cost', () => {
    const history: Sent[] = [
      sent('GET', '/produtos/2', 200, 1),
      sent('GET', '/produtos/1?x=1', 200, 5),
      sent('GET', '/pedidos', 200, 21),
      sent('GET', '/nada', 404, 0),
      sent('POST', '/pedidos', undefined, 3),
      { ...sent('GET', '/health', 200, 0), metrics: undefined },
      { ...sent('DELETE', '/x', 204, 0), metrics: { queries: 'a' } as never },
    ]
    const routes = [{ method: 'GET', path: '/produtos/:id' }]
    expect(routeCosts(history, routes)).toEqual([
      { route: 'GET /pedidos', cost: { queries: 21, rowsRead: 210, handlerMs: 2 } },
      { route: 'GET /produtos/{id}', cost: { queries: 1, rowsRead: 10, handlerMs: 2 } },
    ])
    expect(routeCosts([])).toEqual([])
  })
})

describe('runRoutes', () => {
  const join = { route: 'GET /pedidos', cost: { queries: 1, rowsRead: 20, handlerMs: 2 } }
  const nPlusOne = { route: 'GET /pedidos', cost: { queries: 21, rowsRead: 220, handlerMs: 8 } }
  const health = { route: 'GET /health', cost: { queries: 0, rowsRead: 0, handlerMs: 0.5 } }

  it('holds a quiet day with one query, and an N+1 takes the database down', () => {
    const [ok, slow] = runRoutes([join, nPlusOne], comum)
    expect(ok.summary.passed.availability && ok.summary.passed.p99).toBe(true)
    expect(slow.summary.passed.availability).toBe(false)
    expect(slow.neck?.kind).toBe('db')
  })

  it('a route without queries stays on the server, which holds the rush hour and chokes on Black Friday', () => {
    expect(runRoutes([health], pico)[0].summary.passed.availability).toBe(true)
    const [sale] = runRoutes([health], blackFriday)
    expect(sale.summary.passed.availability).toBe(false)
    expect(sale.neck?.kind).toBe('server')
  })

  it('gives the same numbers for the same cost', () => {
    expect(runRoutes([nPlusOne], pico)).toEqual(runRoutes([nPlusOne], pico))
  })
})
