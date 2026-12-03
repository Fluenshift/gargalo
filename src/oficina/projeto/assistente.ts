// "Perguntar à IA": the player's own Gemini key (kept only in this browser) asks about the stage, with the "Copiar contexto" text.
// Plain fetch to the REST API (https://ai.google.dev/api/generate-content); the key goes in a header, never in the URL.

export const GEMINI_MODEL = 'gemini-3.8-flash'
export const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`
export const KEY_URL = 'https://aistudio.google.com/app/apikey'

const KEY = 'gargalo:gemini-key'

/** Tutor mode: explain and give the next hint, never the whole stage (PRODUCT.md: guide, don't solve). */
export const TUTOR = [
  'Você é um tutor de backend para um iniciante que está fazendo uma etapa de um curso em TypeScript com Postgres.',
  'Responda em português do Brasil, curto e direto.',
  'Explique o conceito por trás da dúvida e dê só a próxima pista: o que olhar, qual arquivo, qual ideia.',
  'Não entregue a solução inteira da etapa nem reescreva os arquivos. Um trecho de até 3 linhas para ilustrar uma ideia pode.',
  'Quando ajudar, aponte a documentação oficial (Hono, MDN, PostgreSQL).',
].join(' ')

export function loadKey(read: (key: string) => string | null = (k) => localStorage.getItem(k)): string {
  try {
    return read(KEY) ?? ''
  } catch {
    return ''
  }
}

/** False when the browser refused to keep it. */
export function saveKey(key: string, write: (key: string, value: string) => void = (k, v) => localStorage.setItem(k, v)): boolean {
  try {
    write(KEY, key.trim())
    return true
  } catch {
    return false
  }
}

export function deleteKey(remove: (key: string) => void = (k) => localStorage.removeItem(k)): void {
  try {
    remove(KEY)
  } catch {
    // Nothing kept, nothing to delete.
  }
}

export function buildRequest(key: string, context: string, question: string): RequestInit {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: TUTOR }] },
      contents: [{ role: 'user', parts: [{ text: `${context}\n\n## Pergunta\n\n${question}` }] }],
    }),
  }
}

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]
  promptFeedback?: { blockReason?: string }
  error?: { message?: string }
}

/** The answer's text, or an Error whose message the player can act on. */
export function parseAnswer(status: number, body: GeminiResponse): string {
  // An invalid key comes back as 400 "API key not valid"; a revoked or restricted one as 401/403.
  if (status === 401 || status === 403 || (status === 400 && /api key/i.test(body.error?.message ?? '')))
    throw new Error('A chave não foi aceita. Confira se colou a chave inteira ou crie outra no Google AI Studio.')
  if (status === 429) throw new Error('A cota da sua chave acabou por agora. Espere um pouco e pergunte de novo.')
  if (status >= 400) throw new Error(`O Gemini recusou o pedido (${status})${body.error?.message ? `: ${body.error.message}` : '.'}`)
  if (body.promptFeedback?.blockReason) throw new Error('O Gemini bloqueou a pergunta. Tente escrever de outro jeito.')
  const text = (body.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('')
  if (!text.trim()) throw new Error('O Gemini não mandou resposta. Pergunte de novo.')
  return text
}

export async function ask(key: string, context: string, question: string, send: typeof fetch = fetch): Promise<string> {
  let res: Response
  try {
    res = await send(GEMINI_URL, buildRequest(key, context, question))
  } catch {
    throw new Error('Não deu para falar com o Gemini. Confira a sua conexão.')
  }
  const body = (await res.json().catch(() => ({}))) as GeminiResponse
  return parseAnswer(res.status, body)
}
