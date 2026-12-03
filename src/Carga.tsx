import { useMemo, useState } from 'react'
import { MIN_AVAILABILITY, ROWS_PER_QUERY } from './oficina/load'
import { CARGAS, P99_GOAL_MS, routeCosts, runRoutes } from './oficina/projeto/carga'
import { loadClient } from './oficina/projeto/http'
import type { Project } from './oficina/projeto/project'
import type { Route } from './oficina/projeto/runtime'
import { SPECS } from './sim/model'

const pct = (n: number) => `${(n * 100).toFixed(n >= 0.9995 ? 0 : 1).replace('.', ',')}%`
const num = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
const plural = (n: number, one: string, many: string) => `${num(n)} ${n === 1 ? one : many}`

/** The project's API in the simulator: each route the HTTP client measured, under the load the player picks. Reads the client's history when it opens. */
export function Carga({ project, routes }: { project: Project; routes?: Route[] }) {
  const [cargaId, setCargaId] = useState(CARGAS[0].id)
  const carga = CARGAS.find((c) => c.id === cargaId)!
  const costs = useMemo(() => routeCosts(loadClient(project.id).history, routes), [project.id, routes])
  const runs = useMemo(() => runRoutes(costs, carga), [costs, carga])

  return (
    <div className="projeto__slot">
      <div className="segmented segmented--small" role="group" aria-label="Carga">
        {CARGAS.map((c) => (
          <button key={c.id} type="button" aria-pressed={c.id === cargaId} onClick={() => setCargaId(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
      <p className="oficina__note">
        Cada rota roda sozinha por 30 s, a {num(carga.rps)} req/s, num servidor e num banco. O servidor soma o tempo do seu código; no banco, cada consulta (e
        cada {num(ROWS_PER_QUERY)} linhas lidas) pesa como uma requisição.
      </p>
      {runs.length === 0 ? (
        <p className="oficina__note">Nenhuma rota medida ainda. Envie uma requisição na aba Requisição e o custo dela aparece aqui.</p>
      ) : (
        <div className="projeto__rows" tabIndex={0} role="region" aria-label={`Rotas em ${carga.label}`}>
          <table className="sheet projeto__sheet carga">
            <thead>
              <tr>
                <th scope="col">Rota</th>
                <th scope="col">p99</th>
                <th scope="col">Disponib.</th>
              </tr>
            </thead>
            <tbody>
              {runs.map(({ route, cost, summary, neck }) => {
                const held = summary.passed.p99 && summary.passed.availability
                return (
                  <tr key={route}>
                    <th scope="row">
                      <b>{route}</b>
                      <span className="carga__cost">
                        {plural(cost.queries, 'consulta', 'consultas')} · {plural(cost.rowsRead, 'linha', 'linhas')} · {num(cost.handlerMs)} ms
                      </span>
                      <span className="carga__cost">Gargalo: {held ? 'nenhum' : neck ? SPECS[neck.kind].label.toLowerCase() : '—'}</span>
                    </th>
                    <td className={summary.passed.p99 ? 'is-ok' : 'is-fail'}>{Number.isFinite(summary.p99Ms) ? `${Math.round(summary.p99Ms)} ms` : '—'}</td>
                    <td className={summary.passed.availability ? 'is-ok' : 'is-fail'}>{pct(summary.availability)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="oficina__note">
        Metas: p99 até {P99_GOAL_MS} ms e {pct(MIN_AVAILABILITY)} das requisições respondidas. Corrigiu uma rota? Mande a requisição de novo: vale a medida mais
        recente.
      </p>
    </div>
  )
}
