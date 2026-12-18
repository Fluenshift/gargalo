// The drawing as a Mermaid flowchart (#324): text the player pastes in a GitHub README or takes to an
// interview, which GitHub draws as the same pieces and links as the board.
import { nodeName } from './sim/debrief'
import type { Architecture } from './sim/model'

/** A Mermaid label in quotes: a double quote would close it early. */
const label = (text: string) => `"${text.replace(/"/g, '#quot;')}"`

export function toMermaid(arch: Architecture): string {
  // Board ids hold `#` (`server#1`), which Mermaid reads as a comment: number the nodes instead.
  const ids = new Map(arch.nodes.map((n, i) => [n.id, `n${i}`]))
  const name = (id: string) => {
    const text = nodeName(arch, id)
    return text.charAt(0).toUpperCase() + text.slice(1)
  }
  return [
    'flowchart LR',
    ...arch.nodes.map((n) => `  ${ids.get(n.id)}[${label(name(n.id))}]`),
    ...arch.edges.filter((e) => ids.has(e.source) && ids.has(e.target)).map((e) => `  ${ids.get(e.source)} --> ${ids.get(e.target)}`),
  ].join('\n')
}
