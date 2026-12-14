import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PATHS, followLink, incidentPlace, navigate, oficinaPlace, pathOf, screenOf } from './route'
import type { Screen } from './route'

describe('followLink', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('goes to the href on a plain click and leaves modified clicks to the browser', () => {
    const pushState = vi.fn()
    vi.stubGlobal('location', { pathname: '/oficina', search: '' })
    vi.stubGlobal('history', { pushState })
    vi.stubGlobal('dispatchEvent', vi.fn())
    vi.stubGlobal('PopStateEvent', class {})
    const click = (extra: object) => {
      const preventDefault = vi.fn()
      followLink({
        button: 0,
        metaKey: false,
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
        preventDefault,
        currentTarget: { getAttribute: () => '/oficina/projetos' } as unknown as Element,
        ...extra,
      })
      return preventDefault
    }
    expect(click({ ctrlKey: true })).not.toHaveBeenCalled()
    expect(pushState).not.toHaveBeenCalled()
    expect(click({})).toHaveBeenCalled()
    expect(pushState).toHaveBeenCalledWith(null, '', '/oficina/projetos')
  })
})

describe('oficinaPlace', () => {
  it('opens the projects list (also for the old exercise paths) or one project', () => {
    expect(screenOf('/oficina/projetos/abc', '')).toBe('oficina')
    expect(oficinaPlace('/oficina')).toEqual({})
    expect(oficinaPlace('/oficina/outra')).toEqual({})
    expect(oficinaPlace('/oficina/projetos/')).toEqual({})
    expect(oficinaPlace('/oficina/projetos/a%20b')).toEqual({ project: 'a b' })
    expect(oficinaPlace('/oficina/projetos/%E0%A4%A')).toEqual({})
  })
})

describe('incidentPlace', () => {
  it('opens the list or one incident', () => {
    expect(screenOf('/incidentes/incidente-metade-fora', '')).toBe('incidentes')
    expect(incidentPlace('/incidentes')).toBeUndefined()
    expect(incidentPlace('/incidentes/')).toBeUndefined()
    expect(incidentPlace('/incidentes/a%20b')).toBe('a b')
    // A truncated link shows the list instead of breaking the app.
    expect(incidentPlace('/incidentes/%E0%A4%A')).toBeUndefined()
  })
})

describe('screenOf', () => {
  it('maps each path to its screen and back', () => {
    for (const s of ['fase', 'carreira', 'perfil', 'livre', 'desafio', 'incidentes', 'oficina', 'design'] as Screen[]) expect(screenOf(pathOf(s), '')).toBe(s)
  })

  it('ignores a trailing slash', () => {
    expect(screenOf('/carreira/', '')).toBe('carreira')
    expect(screenOf('', '')).toBe('fase')
  })

  it('keeps the old query fallbacks', () => {
    expect(screenOf('/', '?oficina')).toBe('oficina')
    expect(screenOf('/', '?design')).toBe('design')
  })

  it('opens a shared phase link and unknown paths on the phase', () => {
    expect(screenOf('/', '?fase=colocar-no-ar&d=abc')).toBe('fase')
    expect(screenOf('/nao-existe', '')).toBe('fase')
  })

  it('lets the path win over a query fallback', () => {
    expect(screenOf('/perfil', '?oficina')).toBe('perfil')
  })
})

describe('navigate', () => {
  afterEach(() => vi.unstubAllGlobals())

  const stub = (pathname: string, search = '') => {
    const pushState = vi.fn()
    const dispatchEvent = vi.fn()
    vi.stubGlobal('location', { pathname, search })
    vi.stubGlobal('history', { pushState })
    vi.stubGlobal('dispatchEvent', dispatchEvent)
    vi.stubGlobal('PopStateEvent', class extends Event {})
    return { pushState, dispatchEvent }
  }

  it('pushes a new entry and announces it', () => {
    const { pushState, dispatchEvent } = stub('/')
    navigate('/carreira')
    expect(pushState).toHaveBeenCalledWith(null, '', '/carreira')
    expect(dispatchEvent.mock.calls[0][0].type).toBe('popstate')
  })

  it('does not stack the same screen twice', () => {
    const { pushState, dispatchEvent } = stub('/perfil')
    navigate('/perfil')
    expect(pushState).not.toHaveBeenCalled()
    expect(dispatchEvent).toHaveBeenCalledOnce()
  })

  it('leaves a shared link for the plain phase', () => {
    const { pushState } = stub('/', '?fase=x&d=y')
    navigate('/')
    expect(pushState).toHaveBeenCalledWith(null, '', '/')
  })
})

describe('vercel.json', () => {
  // The dev server answers index.html on any path, so a screen without a rewrite only fails in production, on reload.
  it('rewrites every screen URL to the app, so opening or reloading it does not 404', () => {
    const { rewrites } = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')) as { rewrites: { source: string; destination: string }[] }
    const sources = rewrites.filter((r) => r.destination === '/index.html').map((r) => r.source)
    for (const path of Object.values(PATHS)) if (path !== '/') expect(sources, path).toContain(path)
    expect(sources, 'the projects under /oficina').toContain('/oficina/(.*)')
    expect(sources, 'each incident under /incidentes').toContain('/incidentes/(.*)')
  })
})
