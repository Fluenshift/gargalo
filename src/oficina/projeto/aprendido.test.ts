import { describe, expect, it } from 'vitest'
import { answer, hasStar, isRight, learnedXp, parseLearned, returningQuestions, type Learned } from './aprendido'
import type { ProjectCourse, Stage } from './stage'

const q = (id: string) => ({ id, text: `Pergunta ${id}?`, options: ['certa', 'errada'], answer: 0, why: 'Porque sim.', step: 'Um passo' })
const stage = (id: string, ...questions: string[]) => ({ id, review: { concepts: [], questions: questions.map(q) } }) as unknown as Stage
const nothing: Learned = { right: [], stars: [] }

describe('answer', () => {
  it('keeps a right answer, ignores a wrong one, and gives the review star once every question of the stage is right', () => {
    const s = stage('a', 'q1', 'q2')
    const one = answer(nothing, 'curso', s, 'q1', true)
    expect(one).toEqual({ right: ['curso:a:q1'], stars: [] })
    expect(answer(one, 'curso', s, 'q2', false)).toEqual(one)
    const all = answer(one, 'curso', s, 'q2', true)
    expect(all).toEqual({ right: ['curso:a:q1', 'curso:a:q2'], stars: ['curso:a'] })
    expect([isRight(one, 'curso', 'a', 'q1'), isRight(one, 'curso', 'a', 'q2'), hasStar(one, 'curso', 'a'), hasStar(all, 'curso', 'a')]).toEqual([
      true,
      false,
      false,
      true,
    ])
  })

  it('never takes back a right answer or a star, and counts each question once', () => {
    const s = stage('a', 'q1')
    const won = answer(nothing, 'curso', s, 'q1', true)
    expect(answer(won, 'curso', s, 'q1', false)).toEqual(won)
    expect(answer(won, 'curso', s, 'q1', true)).toEqual(won)
  })
})

describe('learnedXp', () => {
  it('gives 10 XP per question answered right and 50 per review star', () => {
    expect(learnedXp(nothing)).toBe(0)
    expect(learnedXp({ right: ['c:a:q1', 'c:a:q2', 'c:b:q1'], stars: ['c:a'] })).toBe(80)
  })
})

describe('parseLearned', () => {
  it('reads the saved record and starts over from anything else', () => {
    expect(parseLearned(null)).toEqual(nothing)
    expect(parseLearned('não é json')).toEqual(nothing)
    expect(parseLearned('[1]')).toEqual(nothing)
    expect(parseLearned('{"right":["c:a:q1",3],"stars":"c:a"}')).toEqual({ right: ['c:a:q1'], stars: [] })
  })
})

describe('returningQuestions', () => {
  const course = {
    id: 'c',
    title: 'C',
    summary: '',
    stages: [stage('a', 'a1', 'a2'), stage('b', 'b1', 'b2'), stage('x'), stage('d', 'd1', 'd2', 'd3')],
  } as unknown as ProjectCourse
  const ids = (index: number) => returningQuestions(course, index).map((r) => r.stage.id + '/' + r.question.id)

  it('brings back one question from each of the two stages before, a different one as the course goes on', () => {
    expect(ids(0)).toEqual([])
    expect(ids(1)).toEqual(['a/a2'])
    expect(ids(2)).toEqual(['b/b1', 'a/a1'])
    expect(ids(3)).toEqual(['b/b2'])
  })
})
