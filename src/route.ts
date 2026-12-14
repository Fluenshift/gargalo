// One URL per screen, on the History API: the game has no router dependency.

export type Screen = 'fase' | 'carreira' | 'perfil' | 'livre' | 'desafio' | 'incidentes' | 'oficina' | 'design'

export const PATHS: Record<Screen, string> = {
  fase: '/',
  carreira: '/carreira',
  perfil: '/perfil',
  livre: '/livre',
  desafio: '/desafio',
  incidentes: '/incidentes',
  oficina: '/oficina',
  design: '/design',
}

export const pathOf = (screen: Screen) => PATHS[screen]

/** The screen a URL opens. Unknown paths open the current phase; `?oficina` and `?design` still work on `/`. */
export function screenOf(pathname: string, search: string): Screen {
  const path = pathname.replace(/\/+$/, '') || '/'
  const hit = (Object.keys(PATHS) as Screen[]).find((s) => PATHS[s] === path)
  if (hit && hit !== 'fase') return hit
  if (path.startsWith('/oficina/')) return 'oficina'
  if (path.startsWith('/incidentes/')) return 'incidentes'
  const params = new URLSearchParams(search)
  if (params.has('design')) return 'design'
  if (params.has('oficina')) return 'oficina'
  return 'fase'
}

/** Goes to `path` as a new history entry (none when already there) and tells the screens, like the back button does. */
export function navigate(path: string) {
  if (location.pathname + location.search !== path) history.pushState(null, '', path)
  dispatchEvent(new PopStateEvent('popstate'))
}

export const PROJETOS_PATH = '/oficina/projetos'

/** The incident `/incidentes/<id>` opens; `/incidentes` itself shows the list. */
export function incidentPlace(pathname: string): string | undefined {
  const [, , id] = pathname.replace(/\/+$/, '').split('/')
  return id ? decoded(id) : undefined
}

/** A path segment as typed; undefined for a malformed one (a truncated link), so the screen shows its list. */
function decoded(segment: string): string | undefined {
  try {
    return decodeURIComponent(segment)
  } catch {
    return undefined
  }
}

/** The project `/oficina/projetos/<id>` opens; every other Oficina path (the old exercises included) shows the list. */
export function oficinaPlace(pathname: string): { project?: string } {
  const [, , tab, id] = pathname.replace(/\/+$/, '').split('/')
  const project = tab === 'projetos' && id ? decoded(id) : undefined
  return project ? { project } : {}
}

/** A link's click handler: plain clicks go to its href in place; ctrl/middle click still opens a new tab. */
export function followLink(e: {
  button: number
  metaKey: boolean
  ctrlKey: boolean
  shiftKey: boolean
  altKey: boolean
  preventDefault(): void
  currentTarget: Element
}) {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  e.preventDefault()
  navigate(e.currentTarget.getAttribute('href')!)
}
