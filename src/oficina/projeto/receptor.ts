// The store that receives webhooks in the game (issue #187). The worker blocks the internet, so env.fetch reaches only this:
// it checks the HMAC signature, keeps how many times it saw each delivery, and fails on purpose so retries and backoff show.
// It also stands in for the school app of the Lista de tarefas (#246), which takes the API's notices at /avisos.

/** The store, one of the two origins env.fetch reaches. */
export const LOJA = 'https://loja.exemplo'

/** The school app of the Lista de tarefas: POST /avisos takes any JSON notice, with no signature. */
export const ESCOLA = 'https://escola.exemplo'

/** The secret the API and the store share, handed to the project as env.WEBHOOK_SEGREDO. */
export const WEBHOOK_SEGREDO = 'segredo-combinado-com-a-loja'

export type Fetch = (input: string | URL | Request, init?: RequestInit) => Promise<Response>

/** Where the store tells what it did with each delivery: the Console in the game, nowhere in tests. */
export type ReceptorLog = (level: 'log' | 'warn', text: string) => void

const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')

/** `sha256=` and the hex HMAC-SHA256 of the body: GitHub's X-Hub-Signature-256 format. */
export async function signature(body: string, secret = WEBHOOK_SEGREDO): Promise<string> {
  const text = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', text.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return 'sha256=' + hex(await crypto.subtle.sign('HMAC', key, text.encode(body)))
}

/**
 * The store's fetch. Paths: /webhooks accepts every signed delivery; /instavel refuses the first two attempts of each
 * X-Webhook-Id with 503; /fora-do-ar always answers 503. The school's POST /avisos answers 204 and keeps the body in `avisos`.
 * Another host fails like a network error. `seen` outlives one call so the dev database's deliveries keep their count between requests.
 */
export function receptor(log: ReceptorLog = () => {}, seen = new Map<string, number>(), avisos: unknown[] = []): Fetch {
  return async (input, init) => {
    const req = new Request(input, init)
    const url = new URL(req.url)
    // The school keeps each notice's body in `avisos`, so a test can say what the API announced.
    if (url.origin === ESCOLA) {
      if (url.pathname !== '/avisos' || req.method !== 'POST') {
        log('warn', `Escola: ${req.method} ${url.pathname} → 404 (a escola só recebe POST /avisos)`)
        return new Response(null, { status: 404 })
      }
      const text = await req.text()
      let body: unknown = text
      try {
        body = JSON.parse(text)
      } catch {
        // Not JSON: the text is the notice.
      }
      avisos.push(body)
      log('log', `Escola: POST /avisos → 204 (aviso recebido: ${text})`)
      return new Response(null, { status: 204 })
    }
    if (url.origin !== LOJA) {
      const message = `${url.host} não existe no jogo: env.fetch só alcança ${LOJA} e ${ESCOLA}.`
      log('warn', 'fetch falhou: ' + message)
      throw new TypeError('fetch failed: ' + message)
    }
    const id = req.headers.get('X-Webhook-Id')
    const answer = (status: number, why: string) => {
      log(status < 300 ? 'log' : 'warn', `Loja: ${req.method} ${url.pathname}${id ? ', entrega ' + id : ''} → ${status} (${why})`)
      return Response.json({ status, mensagem: why }, { status })
    }
    if (!['/webhooks', '/instavel', '/fora-do-ar'].includes(url.pathname)) return answer(404, 'caminho não existe na loja')
    if (req.method !== 'POST') return answer(405, 'a loja só recebe POST')
    if (url.pathname === '/fora-do-ar') return answer(503, 'a loja está fora do ar')
    if (!id) return answer(400, 'faltou o cabeçalho X-Webhook-Id')
    if (req.headers.get('X-Webhook-Signature') !== (await signature(await req.text()))) return answer(401, 'assinatura não confere')
    const attempt = (seen.get(id) ?? 0) + 1
    seen.set(id, attempt)
    if (url.pathname === '/instavel' && attempt <= 2) return answer(503, `a loja está instável (tentativa ${attempt}; aceita da 3ª em diante)`)
    return answer(200, `recebido (tentativa ${attempt})`)
  }
}
