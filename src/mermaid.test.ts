import { describe, expect, it } from 'vitest'
import { toMermaid } from './mermaid'
import type { Architecture } from './sim/model'

describe('toMermaid', () => {
  it('writes each piece once, numbering pieces of the same kind, and each link', () => {
    const arch: Architecture = {
      nodes: [
        { id: 'client', kind: 'client' },
        { id: 'lb', kind: 'lb' },
        { id: 'server#0', kind: 'server' },
        { id: 'server#1', kind: 'server' },
        { id: 'db', kind: 'db' },
      ],
      edges: [
        { source: 'client', target: 'lb' },
        { source: 'lb', target: 'server#0' },
        { source: 'lb', target: 'server#1' },
        { source: 'server#0', target: 'db' },
        { source: 'server#1', target: 'db' },
      ],
    }
    const text = toMermaid(arch)
    expect(text.split('\n')[0]).toBe('flowchart LR')
    expect(text).toContain('n2["Servidor 1"]')
    expect(text).toContain('n3["Servidor 2"]')
    expect(text).toContain('n1 --> n2')
    expect(text).toContain('n3 --> n4')
    // No board id with `#` reaches the text, where Mermaid would read a comment.
    expect(text).not.toContain('#0')
    expect(text.split('\n')).toHaveLength(1 + 5 + 5)
  })

  it('skips a link whose end is not on the board', () => {
    const text = toMermaid({ nodes: [{ id: 'client', kind: 'client' }], edges: [{ source: 'client', target: 'gone' }] })
    expect(text).not.toContain('-->')
  })
})
