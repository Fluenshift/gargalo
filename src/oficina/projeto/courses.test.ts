import { describe, expect, it } from 'vitest'
import { COURSES } from './courses'
import { stepFor } from './stage'

// #239: the Oficina has no editor since #214 phase 3; the player writes in their own IDE and sends the folder.
const EDITOR_ERA = [
  /Clique em Abrir/i,
  /aba Banco/i,
  /painel Banco/i,
  /no editor/i,
  /do editor/i,
  /Aplicar migrações/i,
  /Rodar testes/i,
  /árvore de arquivos/i,
  /à esquerda/i,
]

describe('course text speaks of the IDE, not the old editor', () => {
  for (const framework of ['hono', 'fetch'] as const) {
    it(`${framework}: no step, hint or statement mentions the editor`, () => {
      const texts = COURSES.flatMap((c) =>
        c.stages.flatMap((st) => [
          [`${c.id}/${st.id}`, st.statement],
          [`${c.id}/${st.id}`, st.explanation],
          ...st.hints.map((h) => [`${c.id}/${st.id} dica`, h]),
          ...(st.steps ?? [])
            .map((g) => stepFor(g, framework))
            .flatMap((s) => [s.title, s.do, s.learn, s.example?.note].map((t) => [`${c.id}/${st.id}/${s.title}`, t ?? ''])),
        ]),
      )
      const stale = texts.flatMap(([where, text]) => EDITOR_ERA.filter((re) => re.test(text)).map((re) => `${where}: ${re.source}`))
      expect(stale).toEqual([])
    })
  }
})
