import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { escapeFor } from './keys'
import { CONCEPTS, splitTerms } from './concepts'
import type { GlossaryEntry } from './concepts'
import { KindIcon } from './KindIcon'
import { LockIcon } from './LockIcon'
import { levelStatus, piecePhases } from './career'
import type { Passed } from './career'
import { CACHE_TTLS, MAX_RECEIVES, REGIONS, SPECS, TTLS, WEIGHTS, endpointsOf, priceLabel } from './sim/model'
import type { Balance, CacheTtl, Kind, Level, Region, Ttl, Weight } from './sim/model'

const fmt = (n: number) => n.toLocaleString('pt-BR')
const pct = (n: number) => `${(Math.round(n * 1000) / 10).toLocaleString('pt-BR')}%`

const BALANCES: { id: Balance; label: string; hint: string }[] = [
  { id: 'round-robin', label: 'Round robin', hint: 'Um de cada vez, na ordem: todos recebem a mesma parte.' },
  { id: 'least-conn', label: 'Menos conexões', hint: 'Cada servidor recebe na medida do que aguenta.' },
  { id: 'hash', label: 'Hash consistente', hint: 'A mesma chave vai sempre ao mesmo servidor; se um cai, só as chaves dele mudam.' },
]

/**
 * What a piece is, when to use it and what it trades. `children` render at the
 * end, under "Nesta simulação", for per-piece run metrics.
 */
export function Inspector({
  kind,
  level,
  onClose,
  focusOnOpen = false,
  escapeCloses = true,
  children,
  region,
  fixes,
  onOpenCode,
  balance,
  ttl,
  weight,
  cache,
  dlq,
  tag,
  capacity,
  code,
  links,
  sheet,
  onOpenSheet,
}: {
  kind: Kind
  /** The level on screen: a server lists its routes. */
  level?: Level
  onClose: () => void
  /** Move focus to the panel when it opens or changes piece (opened from the parts list). */
  focusOnOpen?: boolean
  /** False while something above the panel (a menu) owns Escape. */
  escapeCloses?: boolean
  children?: ReactNode
  /** Picks made for the level's code challenges (challenge id to option id). */
  fixes?: Record<string, string>
  /** Opens the code of a challenge; absent where the level has none. */
  onOpenCode?: (challengeId: string) => void
  /** How this balancer divides: chosen when the code allows it, `forced` (read-only) when the code decides. */
  balance?: { value: Balance; forced: boolean; editable: boolean; onChange: (b: Balance) => void }
  /** How long resolvers keep this DNS's answers: shorter fails over sooner and costs more. */
  ttl?: { value: Ttl; editable: boolean; onChange: (ttl: Ttl) => void }
  /** This server's weight with its balancer, and the share of the traffic that gives it. */
  weight?: { value: Weight; share: number; editable: boolean; onChange: (w: Weight) => void }
  /** This cache's TTL and jitter, and the share of reads that hit with that TTL. */
  cache?: {
    ttl: CacheTtl
    jitter: boolean
    hitRate: number
    editable: boolean
    onChange: (change: { cacheTtl?: CacheTtl; jitter?: boolean }) => void
  }
  /** Whether this queue moves a message that keeps failing to a dead-letter queue. */
  dlq?: { value: boolean; editable: boolean; onChange: (on: boolean) => void }
  /** What the level says sets this very piece apart ("versão 2"). */
  tag?: string
  /** What this very piece handles, when the level makes it differ from its kind. */
  capacity?: number
  /** The code this server runs, written from its links. */
  code?: string
  /** Regions to choose from for the selected piece; absent on single-region levels and for global pieces. */
  region?: { value: Region; choices: Region[]; editable: boolean; onChange: (r: Region) => void }
  /** Pieces the selected one can link to: the way to draw a link without dragging (keyboard, screen readers). */
  links?: { targets: { id: string; label: string }[]; editable: boolean; onLink: (targetId: string) => void }
  /** Shows the piece's whole ficha: opened for a kind (parts list, result), not for a piece of the drawing. */
  sheet?: { passed: Passed; onPlay: (levelId: string) => void }
  /** On a piece of the drawing: opens its kind's ficha, giving focus back to `opener` on close. */
  onOpenSheet?: (opener: HTMLElement) => void
}) {
  const spec = SPECS[kind]
  const concept = CONCEPTS[kind]
  const titleId = useId()
  const defId = useId()
  const titleRef = useRef<HTMLHeadingElement>(null)
  const rootRef = useRef<HTMLElement>(null)
  const [term, setTerm] = useState<GlossaryEntry | null>(null)
  const [linkTo, setLinkTo] = useState('')
  // The pick stays while it can still be linked; otherwise the first piece that can.
  const chosen = links?.targets.some((t) => t.id === linkTo) ? linkTo : (links?.targets[0]?.id ?? '')
  const [termKind, setTermKind] = useState(kind)
  // A definition belongs to the piece it was opened on.
  if (termKind !== kind) {
    setTermKind(kind)
    setTerm(null)
  }

  useEffect(() => {
    if (focusOnOpen) titleRef.current?.focus()
  }, [kind, focusOnOpen])

  useEffect(() => {
    if (!escapeCloses) return
    const onKey = (e: KeyboardEvent) => {
      if (!escapeFor(e, rootRef.current)) return
      e.preventDefault()
      if (term) setTerm(null)
      else onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [escapeCloses, term, onClose])

  // Each glossary term is linked once per panel, in reading order.
  const seen = new Set<string>()
  const rich = (text: string) =>
    splitTerms(text, seen).map((s, i) =>
      typeof s === 'string' ? (
        s
      ) : (
        <button
          key={i}
          type="button"
          className={`term${term?.id === s.entry.id ? ' is-open' : ''}`}
          aria-expanded={term?.id === s.entry.id}
          aria-controls={defId}
          onClick={() => setTerm((t) => (t?.id === s.entry.id ? null : s.entry))}
        >
          {s.text}
        </button>
      ),
    )

  const finite = spec.capacity !== Infinity
  const shownCapacity = capacity ?? spec.capacity

  return (
    <aside ref={rootRef} className="inspector" aria-labelledby={titleId}>
      <header className="inspector__head">
        <KindIcon kind={kind} size={30} />
        <div>
          <h2 id={titleId} ref={titleRef} tabIndex={-1}>
            {spec.label}
          </h2>
          <p className="inspector__spec">
            {!finite
              ? 'Origem do tráfego'
              : spec.external
                ? `${fmt(shownCapacity)} req/s, ${spec.baseLatencyMs} ms, de outra empresa`
                : `${fmt(shownCapacity)} req/s, ${spec.baseLatencyMs} ms, ${priceLabel(spec, ttl ? spec.ttlCost?.[ttl.value] : spec.cost)}${shownCapacity !== spec.capacity ? ' · máquina antiga' : ''}${tag ? ` · ${tag}` : ''}`}
          </p>
          {/* Stays mounted, hidden, while the ficha shows: closing it gives the focus back to this very button. */}
          {onOpenSheet && (
            <button type="button" className="meter__link inspector__sheet-link" hidden={!!sheet} onClick={(e) => onOpenSheet(e.currentTarget)}>
              Como funciona
            </button>
          )}
        </div>
        <button type="button" className="inspector__close" onClick={onClose} aria-label="Fechar painel" title="Fechar (Esc)">
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden>
            <path d="M3 3l10 10M13 3L3 13" />
          </svg>
        </button>
      </header>

      {region && (
        <section>
          <h3 id={`${titleId}-region`}>Região</h3>
          <div className="segmented" role="group" aria-labelledby={`${titleId}-region`}>
            {region.choices.map((r) => (
              <button key={r} type="button" aria-pressed={region.value === r} disabled={!region.editable} onClick={() => region.onChange(r)}>
                {REGIONS[r]}
              </button>
            ))}
          </div>
        </section>
      )}

      {ttl && spec.ttlCost && (
        <section>
          <h3 id={`${titleId}-ttl`}>TTL das respostas</h3>
          <div className="segmented" role="group" aria-labelledby={`${titleId}-ttl`}>
            {TTLS.map((t) => (
              <button key={t} type="button" aria-pressed={ttl.value === t} disabled={!ttl.editable} onClick={() => ttl.onChange(t)}>
                {t} s · ${spec.ttlCost![t]}
              </button>
            ))}
          </div>
          <p className="inspector__note">
            {rich(`Se um endereço cai, quem já tem a resposta guardada segue indo até ele por até ${ttl.value} s. TTL curto desvia antes e custa mais.`)}
          </p>
        </section>
      )}

      {balance && (
        <section>
          <h3 id={`${titleId}-balance`}>Como divide</h3>
          {balance.forced ? (
            <p className="inspector__note">Dividido pelo código: o velho recebe metade. Para escolher o algoritmo, troque a correção no código.</p>
          ) : (
            <>
              <div className="segmented segmented--wrap" role="group" aria-labelledby={`${titleId}-balance`}>
                {BALANCES.map((b) => (
                  <button key={b.id} type="button" aria-pressed={balance.value === b.id} disabled={!balance.editable} onClick={() => balance.onChange(b.id)}>
                    {b.label}
                  </button>
                ))}
              </div>
              <p className="inspector__note">{BALANCES.find((b) => b.id === balance.value)?.hint}</p>
            </>
          )}
        </section>
      )}

      {weight && (
        <section>
          <h3 id={`${titleId}-weight`}>Peso no balanceador</h3>
          <div className="segmented" role="group" aria-labelledby={`${titleId}-weight`}>
            {WEIGHTS.map((w) => (
              <button key={w} type="button" aria-pressed={weight.value === w} disabled={!weight.editable} onClick={() => weight.onChange(w)}>
                {w}
              </button>
            ))}
          </div>
          <p className="inspector__note">
            {rich(
              `Recebe ${pct(weight.share)} do que o balanceador divide. Peso 1 ao lado de servidores com 10 é um canário: uma fatia pequena do tráfego. Peso 0 tira o servidor da roda sem apagá-lo, como num rollback.`,
            )}
          </p>
        </section>
      )}

      {cache && (
        <section>
          <h3 id={`${titleId}-cache-ttl`}>TTL das chaves</h3>
          <div className="segmented" role="group" aria-labelledby={`${titleId}-cache-ttl`}>
            {CACHE_TTLS.map((t) => (
              <button key={t} type="button" aria-pressed={cache.ttl === t} disabled={!cache.editable} onClick={() => cache.onChange({ cacheTtl: t })}>
                {t} s
              </button>
            ))}
          </div>
          <p className="inspector__note">
            {rich(
              `Cada chave vence ${cache.ttl} s depois de entrar e volta na próxima leitura. TTL curto deixa mais leituras sem acerto: com este, o cache acerta perto de ${pct(cache.hitRate)}.`,
            )}
          </p>
          <label className="toggle">
            <input type="checkbox" checked={cache.jitter} disabled={!cache.editable} onChange={(e) => cache.onChange({ jitter: e.target.checked })} />
            <span>
              <strong>Jitter no TTL</strong>
              Sorteia um TTL um pouco diferente para cada chave, para as que entraram juntas não vencerem no mesmo segundo.
            </span>
          </label>
        </section>
      )}

      {dlq && (
        <section>
          <h3>Mensagens que falham</h3>
          <label className="toggle">
            <input type="checkbox" checked={dlq.value} disabled={!dlq.editable} onChange={(e) => dlq.onChange(e.target.checked)} />
            <span>
              <strong>Fila morta</strong>
              Depois de {MAX_RECEIVES} tentativas que falharam, a mensagem sai da fila e fica guardada à parte, em vez de voltar para sempre.
            </span>
          </label>
        </section>
      )}

      {links && (
        <section>
          <h3 id={`${titleId}-links`}>Ligar a</h3>
          {links.targets.length > 0 ? (
            <form
              className="link-to"
              onSubmit={(e) => {
                e.preventDefault()
                if (chosen) links.onLink(chosen)
              }}
            >
              <select aria-labelledby={`${titleId}-links`} value={chosen} disabled={!links.editable} onChange={(e) => setLinkTo(e.target.value)}>
                {links.targets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
              <button type="submit" className="btn btn--ghost btn--small" disabled={!links.editable}>
                Ligar
              </button>
            </form>
          ) : (
            <p className="inspector__note">Nenhuma peça do desenho aceita uma ligação desta agora.</p>
          )}
        </section>
      )}

      {kind === 'server' && level && (
        <section>
          <h3 id={`${titleId}-routes`}>Endpoints</h3>
          <table className="routes" aria-labelledby={`${titleId}-routes`}>
            <thead>
              <tr>
                <th scope="col">Tráfego</th>
                <th scope="col">CPU</th>
                <th scope="col">Consultas</th>
                <th scope="col">Resposta</th>
              </tr>
            </thead>
            {endpointsOf(level).map((e) => {
              const challenge = onOpenCode ? level.code?.find((c) => c.class === e.class) : undefined
              const fixed = challenge?.options.find((o) => o.id === fixes?.[challenge.id])?.fixes === true
              return (
                <tbody key={e.class}>
                  <tr>
                    <th scope="rowgroup" colSpan={4} className="routes__route">
                      {e.route}
                    </th>
                  </tr>
                  <tr>
                    <td>{Math.round(e.share * 1000) / 10}%</td>
                    <td>{e.cpuMs} ms</td>
                    <td>{e.queries}</td>
                    <td>{e.responseKb} kB</td>
                  </tr>
                  {challenge && (
                    <tr>
                      <td colSpan={4} className="routes__code">
                        <span className="routes__flag">{fixed ? 'código corrigido' : 'código com problema'}</span>
                        <button type="button" className="btn btn--ghost btn--small" onClick={() => onOpenCode?.(challenge.id)}>
                          Ver código
                        </button>
                      </td>
                    </tr>
                  )}
                </tbody>
              )
            })}
          </table>
        </section>
      )}

      {code && (
        <section>
          <h3>Código deste servidor</h3>
          <pre className="code code--wrap" tabIndex={0} aria-label="Código do servidor, escrito a partir das ligações, somente leitura">
            {code}
          </pre>
          <p className="inspector__note">Muda quando você liga, tira ou ajusta uma ligação deste servidor.</p>
        </section>
      )}

      <section>
        <h3>O que é</h3>
        <p>{rich(concept.whatIs)}</p>
      </section>

      {sheet && (
        <section>
          <h3>Como funciona</h3>
          <p>{rich(concept.howItWorks)}</p>
        </section>
      )}

      {sheet && finite && (
        <section>
          <h3 id={`${titleId}-numbers`}>Números no jogo</h3>
          <dl className="facts" aria-labelledby={`${titleId}-numbers`}>
            <dt>Capacidade</dt>
            <dd>{fmt(spec.capacity)} req/s</dd>
            <dt>Latência</dt>
            <dd>{spec.baseLatencyMs} ms</dd>
            <dt>Custo</dt>
            <dd>{spec.external ? 'de outra empresa, fora do orçamento' : priceLabel(spec)}</dd>
            {spec.crashesAbove && (
              <>
                <dt>Cai</dt>
                <dd>acima de {fmt(spec.crashesAbove)}× a capacidade</dd>
              </>
            )}
            {spec.maxCount && (
              <>
                <dt>No desenho</dt>
                <dd>no máximo {spec.maxCount}</dd>
              </>
            )}
          </dl>
        </section>
      )}

      <section>
        <h3>Quando usar</h3>
        <p>{rich(concept.whenToUse)}</p>
      </section>

      <section className="ledger" aria-label="Tradeoffs">
        <div>
          <h3>Ganha</h3>
          <ul>
            {concept.gains.map((t) => (
              <li key={t}>{rich(t)}</li>
            ))}
          </ul>
        </div>
        <div>
          <h3>Paga</h3>
          <ul>
            {concept.costs.map((t) => (
              <li key={t}>{rich(t)}</li>
            ))}
          </ul>
        </div>
      </section>

      <section>
        <h3>Erros comuns</h3>
        <ul className="mistakes">
          {concept.mistakes.map((t) => (
            <li key={t}>{rich(t)}</li>
          ))}
        </ul>
      </section>

      {sheet && (
        <>
          <section>
            <h3>No mundo real</h3>
            <ul className="world">
              {concept.realWorld.map((r) => (
                <li key={r.url}>
                  <a href={r.url} target="_blank" rel="noreferrer">
                    {r.name}
                  </a>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3>O que o jogo simplifica</h3>
            <p className="inspector__note">{concept.simulated}</p>
          </section>

          <section>
            <h3 id={`${titleId}-phases`}>Fases</h3>
            {kind === 'client' ? (
              <p className="inspector__note">Está em todas as fases.</p>
            ) : (
              <ol className="piece-phases" aria-labelledby={`${titleId}-phases`}>
                {piecePhases(kind).map(({ stage, unlocks }) => {
                  const locked = levelStatus(stage.level.id, sheet.passed) === 'locked'
                  const here = stage.level.id === level?.id
                  return (
                    <li key={stage.level.id}>
                      <button
                        type="button"
                        className="piece-phases__level"
                        data-company={stage.company.id}
                        aria-current={here ? 'step' : undefined}
                        disabled={locked || here}
                        onClick={() => sheet.onPlay(stage.level.id)}
                      >
                        <span className="piece-phases__where">
                          {stage.company.name} · {stage.isBoss ? 'chefão' : stage.number}
                        </span>
                        <span className="piece-phases__title">{stage.level.title}</span>
                        <span className="piece-phases__tags">
                          {unlocks && <span>libera a peça</span>}
                          {here && <span>fase atual</span>}
                          {locked && <LockIcon label="bloqueada" />}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ol>
            )}
          </section>
        </>
      )}

      {children && (
        <section className="inspector__run">
          <h3>Nesta simulação</h3>
          {children}
        </section>
      )}

      <div id={defId} className="definition" role="region" aria-live="polite" aria-label="Definição">
        {term && (
          <>
            <p>
              <dfn>{term.term}</dfn> {term.definition}
            </p>
            <button type="button" className="definition__close" onClick={() => setTerm(null)} aria-label="Fechar definição">
              <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden>
                <path d="M3 3l10 10M13 3L3 13" />
              </svg>
            </button>
          </>
        )}
      </div>
    </aside>
  )
}
