import { Handle, Position } from '@xyflow/react'
import type { Node, NodeProps } from '@xyflow/react'
import { useControlScale, useEditor } from './editorContext'
import { KindIcon } from './KindIcon'
import { SPECS, costOf, priceLabel } from './sim/model'
import type { Balance, Kind, Region, Ttl } from './sim/model'
import type { NodeStats } from './sim/engine'
import { waitLabel } from './sim/metrics'

export type ComponentNode = Node<
  {
    kind: Kind
    region?: Region
    balance?: Balance
    ttl?: Ttl
    /** What this piece handles when the level makes it differ from its kind. */ capacity?: number
    stats?: NodeStats
  },
  'component'
>

const fmt = (n: number) => Math.round(n).toLocaleString('pt-BR')

function heat(stats?: NodeStats): 'idle' | 'ok' | 'warm' | 'hot' | 'down' {
  if (!stats) return 'idle'
  if (stats.down) return 'down'
  if (stats.dropRate > 0.001 || stats.utilization > 0.9) return 'hot'
  if (stats.utilization > 0.7) return 'warm'
  return 'ok'
}

/** The × on a selected piece. Only it follows the zoom, so zooming re-renders it and not every piece. */
function RemoveButton({ id, label }: { id: string; label: string }) {
  const { remove } = useEditor()
  const scale = useControlScale()
  return (
    <button
      type="button"
      className="remove-x node__remove nodrag nopan"
      aria-label={`Remover ${label}`}
      title="Remover"
      style={{ transform: `scale(${scale})` }}
      onClick={(e) => {
        e.stopPropagation()
        remove([id])
      }}
    >
      <span aria-hidden>×</span>
    </button>
  )
}

export function NodeCard({ id, data, selected, deletable }: NodeProps<ComponentNode>) {
  const { editable } = useEditor()
  const spec = SPECS[data.kind]
  const { stats } = data
  const state = heat(stats)
  const finite = spec.capacity !== Infinity
  const odd = data.capacity !== undefined && data.capacity !== spec.capacity

  return (
    <div className={`node node--${data.kind} heat--${state}${selected ? ' is-selected' : ''}`}>
      {data.kind !== 'client' && <Handle type="target" position={Position.Left} />}
      <div className="node__title">
        <KindIcon kind={data.kind} size={18} />
        {spec.label}
      </div>
      {stats ? (
        <>
          <div className="node__load">{state === 'down' ? 'Fora do ar' : `${fmt(stats.load)} req/s`}</div>
          {finite && state !== 'down' && (
            <div className="node__bar" aria-hidden>
              <span style={{ width: `${Math.min(100, stats.utilization * 100)}%` }} />
            </div>
          )}
          {stats.backlog !== undefined && state !== 'down' && (
            <div className="node__queue">
              fila {fmt(stats.backlog)}
              {stats.backlog > 0 && ` · ${waitLabel(stats.waitMs ?? 0)}`}
            </div>
          )}
          {stats.lagMs !== undefined && state !== 'down' && (
            <div className="node__queue">
              atraso {waitLabel(stats.lagMs, data.kind === 'search' ? 'sem tópico' : 'sem primário')}
              {Number.isFinite(stats.lagMs) && ` · ${Math.round((stats.staleRate ?? 0) * 100)}% velhas`}
            </div>
          )}
          {(stats.refused ?? 0) >= 1 && <div className="node__queue">recusando {fmt(stats.refused ?? 0)}/s (429)</div>}
          {stats.dropRate > 0.001 && state !== 'down' && <div className="node__drop">perdendo {Math.round(stats.dropRate * 100)}%</div>}
        </>
      ) : (
        <div className="node__spec">
          {finite ? `${fmt(data.capacity ?? spec.capacity)} req/s` : 'origem do tráfego'}
          {(spec.cost > 0 || spec.costPerMillion) && <span>{priceLabel(spec, costOf({ id, ...data }))}</span>}
        </div>
      )}
      {odd && <div className="node__tag">máquina antiga</div>}
      {spec.maxOut > 0 && <Handle type="source" position={Position.Right} />}
      {selected && editable && deletable && <RemoveButton id={id} label={spec.label} />}
    </div>
  )
}
