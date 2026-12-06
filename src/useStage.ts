import { useState } from 'react'
import { loadSavedResults } from './oficina/progress'
import { answer, hasStar, learnedXp, loadLearned, saveLearned } from './oficina/projeto/aprendido'
import { explain } from './oficina/projeto/explain'
import type { Project } from './oficina/projeto/project'
import { resumeStage, runStage, saveStageResult, stagePassed, type ProjectCourse, type Stage, type StageResult } from './oficina/projeto/stage'

/** Where the player is in a course: the stage, its last run, and the run itself. The strip, the Testes panel and the guide share it. */
export function useStage(project: Project, course: ProjectCourse) {
  const [saved, setSaved] = useState(loadSavedResults)
  const [index, setIndex] = useState(() => resumeStage(course, loadSavedResults()))
  const [run, setRun] = useState<{ result: StageResult; xp: number }>()
  const [running, setRunning] = useState(false)
  // Failed runs per stage this visit: the help shows after the first (#241), with one hint each.
  const [failed, setFailed] = useState<Record<string, number>>({})
  const [status, setStatus] = useState('')
  // The review answers (#242), shared by "O que você aprendeu", the questions that come back and the review star.
  const [learned, setLearned] = useState(loadLearned)

  const stage = course.stages[index]
  const passed = stagePassed(saved, course.id, stage.id)
  const failure = run?.result.tests.find((t) => !t.passed)
  const done = (i: number) => stagePassed(saved, course.id, course.stages[i].id)
  /** A stage opens once the one before it passed. */
  const open = (i: number) => i === 0 || done(i - 1)

  const go = (i: number) => {
    setIndex(i)
    setRun(undefined)
    setStatus('')
  }

  /** Answers a review question of `of` (this stage or one before it); returns the XP it added and whether it completed that stage's review star. */
  const respond = (of: Stage, question: string, right: boolean) => {
    const next = answer(learned, course.id, of, question, right)
    if (next === learned) return { xp: 0, star: false }
    saveLearned(next)
    setLearned(next)
    return { xp: learnedXp(next) - learnedXp(learned), star: next.stars.length > learned.stars.length }
  }

  const start = async (judged = project) => {
    setRunning(true)
    setStatus('Rodando os testes da etapa…')
    try {
      const result = await runStage(judged, stage)
      let xp = 0
      if (result.passed) {
        const kept = saveStageResult(course.id, stage.id, result)
        setSaved(kept.results)
        xp = kept.xp
      } else setFailed((f) => ({ ...f, [stage.id]: (f[stage.id] ?? 0) + 1 }))
      setRun({ result, xp })
      const count = `${result.tests.filter((t) => t.passed).length} de ${stage.tests.length} testes passaram.`
      const newHint = !result.passed && (failed[stage.id] ?? 0) < stage.hints.length
      setStatus(result.passed ? `${count} ${result.stars} de 3 estrelas.` : `${count}${newHint ? ' Uma dica nova apareceu abaixo da conferência.' : ''}`)
    } catch (err) {
      setStatus(`Os testes não rodaram: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setRunning(false)
    }
  }

  return {
    course,
    index,
    stage,
    passed,
    run,
    running,
    failed: failed[stage.id] ?? 0,
    failure,
    explanation: failure && explain(failure),
    status,
    learned,
    reviewStar: hasStar(learned, course.id, stage.id),
    done,
    open,
    go,
    start,
    respond,
  }
}

export type StageState = ReturnType<typeof useStage>
