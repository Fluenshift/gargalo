import { useId, useState } from 'react'
import { mathOf } from './estimate'
import type { Estimate, EstimateVerdict } from './estimate'
import { SPECS } from './sim/model'
import type { Kind } from './sim/model'

/** The optional guess before building: how many servers and which piece gives out first. */
export function EstimateForm({ kinds, onSave, onSkip }: { kinds: Kind[]; onSave: (guess: Estimate) => void; onSkip: () => void }) {
  const id = useId()
  const [servers, setServers] = useState('')
  const [piece, setPiece] = useState<Kind>(kinds.includes('server') ? 'server' : kinds[0])
  const n = Number(servers)
  return (
    <section className="estimate" aria-labelledby={`${id}-t`}>
      <h3 id={`${id}-t`}>Faça a conta de cabeça</h3>
      <p>
        Antes de montar: quantos servidores você acha que precisa e qual peça vai dar o primeiro sinal de aperto? No fim, o jogo mostra o seu chute ao lado da
        conta.
      </p>
      <label>
        Servidores <input type="number" min={1} step={1} inputMode="numeric" value={servers} onChange={(e) => setServers(e.target.value)} />
      </label>{' '}
      <label>
        Gargalo{' '}
        <select value={piece} onChange={(e) => setPiece(e.target.value as Kind)}>
          {kinds.map((k) => (
            <option key={k} value={k}>
              {SPECS[k].label}
            </option>
          ))}
        </select>
      </label>
      <div className="estimate__actions">
        <button
          type="button"
          className="btn btn--ghost btn--small"
          disabled={!Number.isInteger(n) || n < 1}
          onClick={() => onSave({ servers: n, bottleneck: piece })}
        >
          Guardar chute
        </button>
        <button type="button" className="btn btn--ghost btn--small" onClick={onSkip}>
          Pular
        </button>
      </div>
    </section>
  )
}

/** The guess next to what the simulation showed, with the sum. */
export function EstimateResult({ guess, verdict, won }: { guess: Estimate; verdict: EstimateVerdict; won: boolean }) {
  return (
    <section className="estimate" aria-label="Seu chute e a conta">
      <h3>Seu chute × a conta</h3>
      <p>
        Servidores: você chutou {guess.servers}, a conta dá {verdict.needed} {verdict.serversOk ? '(dentro de 50%, certo)' : '(fora de 50%)'}.
      </p>
      <p className="hint">{mathOf(verdict)}</p>
      <p>
        Gargalo: você chutou {SPECS[guess.bottleneck].label}
        {verdict.real ? `, a simulação apontou ${SPECS[verdict.real].label} ` : ', a simulação não apontou nenhum '}
        {verdict.bottleneckOk ? '(certo).' : '(errado).'}
      </p>
      {verdict.hit && <p className="estimate__stamp">{won ? 'Selo de estimativa certa guardado.' : 'Estimativa certa: vença a fase para ganhar o selo.'}</p>}
    </section>
  )
}
