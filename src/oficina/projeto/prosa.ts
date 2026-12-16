// Commands, flags, file names, routes and identifiers inside running text are code: they get the mono font (#294).
// Without it the sans font joins the two hyphens of `bun --version` into a dash.

const URL = 'https?://[^\\s,)\'"]*[\\w/]'
const EMAIL = '[\\w.-]+@[\\w-]+(?:\\.[\\w-]+)+'
const MEDIA = '\\b(?:application|text)/[\\w.+-]*\\w'
const IMPORT = '(?<![\\w./])\\.{1,2}/[\\w./-]*[\\w/]'
const DOTTED = '\\b[a-zA-Z_]\\w*(?:\\.[a-zA-Z_]\\w*)+\\b'
const TRYCATCH = '\\btry/catch\\b'
const SQLCOMMENT = '--(?= \u2026)'
const HTTP = '(?:GET|POST|PUT|PATCH|DELETE) /(?:[\\w/:.?=&{}-]*[\\w/}=])?'
const COMMAND = 'bun (?:run [\\w:-]+|--?[\\w-]+|install|test|add|dev|start|init)(?: (?:--?[\\w-]+|[\\w@=:-]*[./][\\w./:@=-]*[\\w/]))*'
const FLAG = '(?<![\\w-])--[a-z][\\w-]*'
const FILE = '(?<![\\w/.-])(?:[\\w.-]+/)*[\\w-]+\\.(?:tsx?|jsx?|json|sql|md|toml|zip|env)\\b'
const DIR = '\\b(?:src|migrations|tests?|node_modules)/(?:[\\w./-]*[\\w/])?'
const ROUTE = '(?<![\\w/.])/[\\w:-]+(?:/[\\w:-]+)*'
const CALL = '\\b[a-z]\\w*(?:\\.[a-z]\\w*)*\\([^()]*\\)'
const CAMEL = '\\b(?!macOS|iOS)[a-z]+[A-Z]\\w*'
const SNAKE = '\\b[a-z]+(?:_[a-z0-9]+)+\\b'

const CODE = new RegExp([URL, EMAIL, MEDIA, IMPORT, TRYCATCH, SQLCOMMENT, HTTP, COMMAND, FLAG, FILE, DIR, ROUTE, CALL, DOTTED, CAMEL, SNAKE].join('|'), 'g')

/** Plain text cut in pieces; `code` pieces are what the mono font is for. Backticks mark code by hand: `bun test`. */
export function codeParts(text: string): { text: string; code: boolean }[] {
  const parts: { text: string; code: boolean }[] = []
  let last = 0
  for (const m of text.matchAll(CODE)) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index), code: false })
    parts.push({ text: m[0], code: true })
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push({ text: text.slice(last), code: false })
  return parts
}
