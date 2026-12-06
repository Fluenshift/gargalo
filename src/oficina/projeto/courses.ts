// The guided course a project follows in its Etapa panel.

import { cursoBanco } from './cursoBanco'
import { cursoBusca } from './cursoBusca'
import { cursoFundamentos } from './cursoFundamentos'
import { cursoJwt } from './cursoJwt'
import { cursoLimite } from './cursoLimite'
import { cursoPedidos } from './cursoPedidos'
import { cursoWebhooks } from './cursoWebhooks'
import { revisaoCourse } from './revisao'
import type { ProjectCourse } from './stage'

/** The courses a project can follow; add a new one here. */
export const COURSES: ProjectCourse[] = [cursoFundamentos, cursoPedidos, cursoBanco, cursoBusca, cursoJwt, cursoLimite, cursoWebhooks, revisaoCourse]

/** Projects saved before there was a choice have no course: they follow the orders API. */
export const courseOf = (id: string | undefined) => COURSES.find((c) => c.id === id) ?? cursoPedidos
