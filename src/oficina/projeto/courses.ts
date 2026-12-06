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

/** The courses a project can follow; add a new one here. */
export const COURSES: ProjectCourse[] = [
  cursoFundamentos,
  cursoTarefas,
  cursoPedidos,
  cursoBanco,
  cursoBusca,
  cursoJwt,
  cursoLimite,
  cursoWebhooks,
  revisaoCourse,
]

/** Projects saved before there was a choice have no course: they follow the orders API. */
export const courseOf = (id: string | undefined) => COURSES.find((c) => c.id === id) ?? cursoPedidos

/** The course that must be finished before `course` opens, while it isn't. */
export function lockedBy(course: ProjectCourse, results: Results): ProjectCourse | undefined {
  const before = COURSES.find((c) => c.id === course.after)
  return before && !before.stages.every((s) => stagePassed(results, before.id, s.id)) ? before : undefined
}
