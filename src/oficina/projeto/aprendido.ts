// "O que você aprendeu" (#242): the answers to the review questions of each stage, the review stars they earn, and their XP.

import { XP_PER_ANSWER, XP_PER_STAR } from '../../score'
import type { ProjectCourse, Question, Stage } from './stage'

export const LEARNED_KEY = 'gargalo:aprendido'

/** What the player got right: question keys (course:stage:question), and the stages (course:stage) with every question right. */
export interface Learned {
  right: string[]
  stars: string[]
}

const key = (course: string, stage: string, question?: string) => [course, stage, question].filter(Boolean).join(':')

/** The record after one answer: a right one is kept for good, and the review star comes once every question of the stage is right. */
export function answer(learned: Learned, course: string, stage: Stage, question: string, right: boolean): Learned {
  const k = key(course, stage.id, question)
  if (!right || learned.right.includes(k)) return learned
  const rightNow = [...learned.right, k]
  const all = stage.review!.questions.every((q) => rightNow.includes(key(course, stage.id, q.id)))
  return { right: rightNow, stars: all ? [...learned.stars, key(course, stage.id)] : learned.stars }
}

export const isRight = (learned: Learned, course: string, stage: string, question: string) => learned.right.includes(key(course, stage, question))

/** The review star of a stage: every one of its questions answered right. */
export const hasStar = (learned: Learned, course: string, stage: string) => learned.stars.includes(key(course, stage))

/** XP of the review: each question answered right, and each review star as any star. */
export const learnedXp = (learned: Learned) => learned.right.length * XP_PER_ANSWER + learned.stars.length * XP_PER_STAR

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

/** The saved record; anything else (nothing saved, corrupt) starts over. */
export function parseLearned(raw: string | null): Learned {
  try {
    const parsed: unknown = JSON.parse(raw ?? '{}')
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      const { right, stars } = parsed as Record<string, unknown>
      return { right: strings(right), stars: strings(stars) }
    }
  } catch {
    // Corrupt: start the record over.
  }
  return { right: [], stars: [] }
}

export function loadLearned(): Learned {
  try {
    return parseLearned(localStorage.getItem(LEARNED_KEY))
  } catch {
    return parseLearned(null)
  }
}

export function saveLearned(learned: Learned) {
  try {
    localStorage.setItem(LEARNED_KEY, JSON.stringify(learned))
  } catch {
    // Storage off: the answers hold for this visit only, like a stage result (keepResult).
  }
}

/** At the start of stage `index`: one question back from each of the two stages before, a different one as the course goes on. */
export function returningQuestions(course: ProjectCourse, index: number): { stage: Stage; question: Question }[] {
  return [index - 1, index - 2].flatMap((i) => {
    const stage = course.stages[i]
    const questions = stage?.review?.questions ?? []
    return questions.length ? [{ stage, question: questions[index % questions.length] }] : []
  })
}
