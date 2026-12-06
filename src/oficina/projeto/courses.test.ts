import { describe, expect, it } from 'vitest'
import { ALL_COURSES, COURSES, RETIRED, courseOf, isRetired, lockedBy } from './courses'
import { docsFor } from './docs'
import { stageResultId, stepFor } from './stage'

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
      const texts = ALL_COURSES.flatMap((c) =>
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

// #242: the review card links each concept to its official page and names the step where a wrong answer's concept came in.
describe('review questions', () => {
  it('have concepts with an official page, 2 or 3 questions with distinct options, a right answer among them and a real step', () => {
    const url = new Map((['hono', 'fetch'] as const).flatMap((f) => docsFor(f).flatMap((s) => s.entries.map((e) => [e.id, e.url]))))
    const problems = ALL_COURSES.flatMap((c) =>
      c.stages.flatMap((st) => {
        if (!st.review) return []
        const where = `${c.id}/${st.id}`
        const titles = new Set((st.steps ?? []).map((s) => s.title))
        const { concepts, questions } = st.review
        return [
          ...concepts.filter((id) => !url.get(id)).map((id) => `${where}: conceito ${id} sem página oficial`),
          ...(questions.length >= 2 && questions.length <= 3 ? [] : [`${where}: ${questions.length} perguntas`]),
          ...(new Set(questions.map((q) => q.id)).size === questions.length ? [] : [`${where}: ids repetidos`]),
          ...questions.flatMap((q) => [
            ...(titles.has(q.step) ? [] : [`${where}/${q.id}: passo "${q.step}" não existe`]),
            ...(q.answer >= 0 && q.answer < q.options.length ? [] : [`${where}/${q.id}: resposta fora das opções`]),
            ...(new Set(q.options).size === q.options.length ? [] : [`${where}/${q.id}: opções repetidas`]),
          ]),
        ]
      }),
    )
    expect(problems).toEqual([])
  })
})

describe('a course that opens after another (#245)', () => {
  const tarefas = courseOf('tarefas')
  const passed = (ids: string[]) => Object.fromEntries(ids.map((id) => [stageResultId('fundamentos', id), { stars: 1, cost: 0, p99Ms: 0, availability: 1 }]))
  const all = courseOf('fundamentos').stages.map((s) => s.id)

  it('stays locked until every stage of the course before it has passed', () => {
    expect(lockedBy(tarefas, {})?.id).toBe('fundamentos')
    expect(lockedBy(tarefas, passed(all.slice(0, -1)))?.id).toBe('fundamentos')
    expect(lockedBy(tarefas, passed(all))).toBeUndefined()
  })

  it('never locks a course without a prerequisite', () => {
    expect(lockedBy(courseOf('fundamentos'), {})).toBeUndefined()
  })
})

describe('the courses on offer (#247)', () => {
  it('are Fundamentos, Lista de tarefas and the code review, in that order', () => {
    expect(COURSES.map((c) => c.id)).toEqual(['fundamentos', 'tarefas', 'revisao'])
  })

  it('leave the six older courses out of the choice, but a saved project still finds its course', () => {
    expect(RETIRED.map((c) => c.id)).toEqual(['ecommerce', 'banco', 'busca', 'jwt', 'rate-limit', 'webhooks'])
    for (const c of RETIRED) {
      expect(courseOf(c.id)).toBe(c)
      expect(isRetired(c)).toBe(true)
    }
    expect(COURSES.some(isRetired)).toBe(false)
  })
})
