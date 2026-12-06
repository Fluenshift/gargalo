// The guided course a project follows in its Etapa panel.

import { cursoBanco } from './cursoBanco'
import { cursoBusca } from './cursoBusca'
import { cursoFundamentos } from './cursoFundamentos'
import { cursoJwt } from './cursoJwt'
import { cursoLimite } from './cursoLimite'
import { cursoPedidos } from './cursoPedidos'
import { cursoTarefas } from './cursoTarefas'
import { cursoWebhooks } from './cursoWebhooks'
import { revisaoCourse } from './revisao'
import type { Results } from '../../score'
import { stagePassed, type ProjectCourse } from './stage'

/** The courses a new project can follow, in the order of the trail (#235): add a new one here. */
export const COURSES: ProjectCourse[] = [cursoFundamentos, cursoTarefas, revisaoCourse]

/** Courses that left the choice (#235, decision 7): their references and tests stay, and a saved project opens to download its kit. */
export const RETIRED: ProjectCourse[] = [cursoPedidos, cursoBanco, cursoBusca, cursoJwt, cursoLimite, cursoWebhooks]

/** Every course in the repository, offered or retired: what content checks go over. */
export const ALL_COURSES: ProjectCourse[] = [...COURSES, ...RETIRED]

export const isRetired = (course: ProjectCourse) => RETIRED.includes(course)

/** Projects saved before there was a choice have no course: they follow the orders API. */
export const courseOf = (id: string | undefined) => ALL_COURSES.find((c) => c.id === id) ?? cursoPedidos

/** The course that must be finished before `course` opens, while it isn't. */
export function lockedBy(course: ProjectCourse, results: Results): ProjectCourse | undefined {
  const before = COURSES.find((c) => c.id === course.after)
  return before && !before.stages.every((s) => stagePassed(results, before.id, s.id)) ? before : undefined
}
