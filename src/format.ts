// Number formats shared by the result screen, the meters and the debrief text.

export const pct = (n: number) => `${(n * 100).toFixed(n >= 0.9995 ? 0 : 1).replace('.', ',')}%`
export const ms = (n: number) => `${Math.round(n)} ms`
export const money = (n: number) => `$${n.toFixed(2).replace('.', ',')}`
export const count = (n: number) => Math.round(n).toLocaleString('pt-BR')
