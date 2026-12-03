import { describe, expect, it } from 'vitest'
import { GEMINI_URL, TUTOR, ask, buildRequest, deleteKey, loadKey, parseAnswer, saveKey } from './assistente'

const answer = (text: string) => ({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] })

describe('buildRequest', () => {
  it('sends the key in a header, the tutor instruction and the context with the question', () => {
    const init = buildRequest('k-123', '# Etapa: CRUD', 'Por que dá 404?')
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual({ 'Content-Type': 'application/json', 'x-goog-api-key': 'k-123' })
    const body = JSON.parse(init.body as string)
    expect(body.systemInstruction.parts[0].text).toBe(TUTOR)
    expect(body.contents).toEqual([{ role: 'user', parts: [{ text: '# Etapa: CRUD\n\n## Pergunta\n\nPor que dá 404?' }] }])
    expect(init.body).not.toContain('k-123')
  })

  it('keeps the key out of the URL', () => {
    expect(GEMINI_URL).toMatch(/^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/[\w.-]+:generateContent$/)
  })
})

describe('parseAnswer', () => {
  it('joins the parts of the first candidate', () => {
    expect(parseAnswer(200, { candidates: [{ content: { parts: [{ text: 'Olhe ' }, { text: 'o index.ts.' }] } }] })).toBe('Olhe o index.ts.')
  })

  it.each([
    [400, { error: { message: 'API key not valid. Please pass a valid API key.' } }, /chave não foi aceita/],
    [403, {}, /chave não foi aceita/],
    [429, { error: { message: 'Resource exhausted' } }, /cota/],
    [500, { error: { message: 'Internal' } }, /recusou o pedido \(500\): Internal/],
    [503, {}, /recusou o pedido \(503\)\./],
    [200, { promptFeedback: { blockReason: 'SAFETY' } }, /bloqueou/],
    [200, { candidates: [] }, /não mandou resposta/],
    [200, answer('  '), /não mandou resposta/],
  ])('status %i explains what went wrong', (status, body, message) => {
    expect(() => parseAnswer(status, body)).toThrow(message)
  })
})

describe('ask', () => {
  it('posts to Gemini and returns the text', async () => {
    const calls: [string, RequestInit][] = []
    const send = (async (url: string, init: RequestInit) => {
      calls.push([url, init])
      return new Response(JSON.stringify(answer('Registre a rota.')), { status: 200 })
    }) as typeof fetch
    expect(await ask('k', 'ctx', 'q', send)).toBe('Registre a rota.')
    expect(calls[0][0]).toBe(GEMINI_URL)
  })

  it('says when the network fails or the body is not JSON', async () => {
    await expect(ask('k', 'c', 'q', (async () => Promise.reject(new TypeError('Failed to fetch'))) as typeof fetch)).rejects.toThrow(/conexão/)
    await expect(ask('k', 'c', 'q', (async () => new Response('<html>', { status: 502 })) as typeof fetch)).rejects.toThrow(/502/)
  })
})

describe('the key', () => {
  it('is saved trimmed, read back and deleted', () => {
    const store = new Map<string, string>()
    expect(saveKey('  abc  ', (k, v) => store.set(k, v))).toBe(true)
    expect(loadKey((k) => store.get(k) ?? null)).toBe('abc')
    deleteKey((k) => store.delete(k))
    expect(loadKey((k) => store.get(k) ?? null)).toBe('')
  })

  it('survives a browser that refuses storage', () => {
    const boom = () => {
      throw new Error('denied')
    }
    expect(saveKey('abc', boom)).toBe(false)
    expect(loadKey(boom)).toBe('')
    expect(() => deleteKey(boom)).not.toThrow()
  })
})
