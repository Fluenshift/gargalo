import { describe, expect, it } from 'vitest'
import { ALL_COURSES } from './courses'
import { codeParts } from './prosa'

describe('code in running text (#294)', () => {
  it('sets a command with two hyphens apart as code', () => {
    expect(codeParts('rode bun --version no terminal.')).toEqual([
      { text: 'rode ', code: false },
      { text: 'bun --version', code: true },
      { text: ' no terminal.', code: false },
    ])
  })

  it('leaves plain sentences alone and keeps punctuation out of the code', () => {
    expect(codeParts('Responde 404 quando não existe.')).toEqual([{ text: 'Responde 404 quando não existe.', code: false }])
    expect(codeParts('Chame GET /ola.').filter((p) => p.code)).toEqual([{ text: 'GET /ola', code: true }])
  })

  it('leaves no command, flag, file, route or dotted name in plain type, in any step of any course', () => {
    const leftovers: string[] = []
    for (const course of ALL_COURSES)
      for (const stage of course.stages)
        for (const step of stage.steps ?? []) {
          const texts = [step, ...Object.values(step.byFramework ?? {})].flatMap((s) => [s.do, s.learn, s.example?.note])
          for (const text of texts)
            for (const part of codeParts((text ?? '').replace(/\[([^\]]+)\]\([\w-]+\)/g, '$1')))
              if (!part.code && /--[a-z]|\bbun |\w\.(?:ts|json|sql)\b|\b(?:GET|POST|PATCH|DELETE) \/|[a-zA-Z]\.[a-zA-Z]/.test(part.text))
                leftovers.push(`${course.id}/${step.title}: ${part.text}`)
        }
    expect(leftovers).toEqual([])
  })
})
