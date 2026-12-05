import { PGlite } from '@electric-sql/pglite'
import { deflateRawSync } from 'node:zlib'
import { beforeAll, describe, expect, it } from 'vitest'
import type { TestResult } from '../exercise'
import { checkTests } from './checklist'
import { COURSES } from './courses'
import { MAX_BYTES, MAX_FILES, readSubmission, zipEntries, type UploadEntry } from './envio'
import type { Framework, Project } from './project'
import { executeProjectTests } from './runtime'
import { evaluateStage, type Stage, type StageResult } from './stage'
import { crc32, zip } from './zip'

let pg: PGlite
beforeAll(async () => {
  pg = await PGlite.create()
}, 60_000)

async function run(project: Project, stage: Stage): Promise<StageResult> {
  const out: TestResult[] = []
  await executeProjectTests(
    { project, tests: [...stage.tests, ...checkTests(stage.checklist)], seed: stage.seed },
    pg,
    ({ index, result }) => (out[index] = result),
  )
  return evaluateStage(project, stage, out)
}

/** The verdict without timings, which vary from run to run. */
const verdict = (r: StageResult) => ({
  passed: r.passed,
  stars: r.stars,
  tests: r.tests.map((t) => [t.name, t.passed, t.message]),
  checklist: r.checklist.map((c) => [c.id, c.passed]),
})

const enc = new TextEncoder()
const entry = (path: string, text: string): UploadEntry => {
  const bytes = enc.encode(text)
  return { path, size: bytes.length, read: async () => bytes }
}

/** A folder as the browser hands it over: under the folder's name, with what an npm project has around the code. */
const folder = (files: Record<string, string>): UploadEntry[] => [
  ...Object.entries(files).map(([p, t]) => entry(`minha-api/${p}`, t)),
  entry('minha-api/package.json', '{}'),
  entry('minha-api/node_modules/hono/src/index.ts', 'export {}'),
  entry('minha-api/.git/HEAD', 'ref: refs/heads/main'),
  entry('minha-api/src/infra/servidor.ts', 'gerado pelo kit'),
  entry('minha-api/tests/etapa.test.ts', 'testes do kit'),
]

/** What Windows' "Compactar" and `zip -r` write: deflated entries, backslashes from some tools. */
function deflatedZip(files: Record<string, string>, top = ''): Uint8Array {
  const local: Uint8Array[] = []
  const central: Uint8Array[] = []
  let offset = 0
  for (const [path, text] of Object.entries(files)) {
    const name = enc.encode(top + path.replaceAll('/', '\\'))
    const raw = enc.encode(text)
    const data = new Uint8Array(deflateRawSync(raw))
    const head = (sig: number, size: number) => {
      const v = new DataView(new ArrayBuffer(size))
      v.setUint32(0, sig, true)
      return v
    }
    const common = (v: DataView, at: number) => {
      v.setUint16(at + 4, 8, true) // method: deflate
      v.setUint32(at + 10, crc32(raw), true)
      v.setUint32(at + 14, data.length, true)
      v.setUint32(at + 18, raw.length, true)
      v.setUint16(at + 22, name.length, true)
    }
    const l = head(0x04034b50, 30)
    common(l, 4)
    const c = head(0x02014b50, 46)
    common(c, 6)
    c.setUint32(42, offset, true)
    local.push(new Uint8Array(l.buffer), name, data)
    central.push(new Uint8Array(c.buffer), name)
    offset += 30 + name.length + data.length
  }
  const size = central.reduce((n, c) => n + c.length, 0)
  const e = new DataView(new ArrayBuffer(22))
  e.setUint32(0, 0x06054b50, true)
  e.setUint16(8, Object.keys(files).length, true)
  e.setUint16(10, Object.keys(files).length, true)
  e.setUint32(12, size, true)
  e.setUint32(16, offset, true)
  return new Uint8Array(Buffer.concat([...local, ...central, new Uint8Array(e.buffer)]))
}

const filesOf = async (entries: UploadEntry[]) => {
  const s = await readSubmission(entries)
  if ('error' in s) throw new Error(s.error)
  return s.files
}

describe('envio', () => {
  // Phase 1 of the spec: code written outside the site gets, once sent, the result the same code gets in the editor.
  for (const course of COURSES) {
    const stage = course.stages.at(-1)!
    for (const framework of ['hono', 'fetch'] as Framework[]) {
      it(`${course.id} (${framework}): pasta e .zip dão o mesmo resultado que o editor`, async () => {
        const files = stage.reference[framework]
        const project = (f: Record<string, string>): Project => ({ id: `envio-${course.id}`, framework, files: f })
        const sent = {
          pasta: await filesOf(folder(files)),
          zip: await filesOf(zipEntries(zip(files))),
          deflate: await filesOf(zipEntries(deflatedZip(files, 'minha-api\\'))),
        }
        const kept = Object.fromEntries(Object.entries(files).filter(([p]) => p.startsWith('src/') || p.startsWith('migrations/')))
        for (const got of Object.values(sent)) expect(got).toEqual(kept)
        const editor = verdict(await run(project(files), stage))
        for (const got of Object.values(sent)) expect(verdict(await run(project(got), stage))).toEqual(editor)
      }, 120_000)
    }
  }

  it('keeps src/ and migrations/ only, from the folder that holds src/index.ts', async () => {
    const files = await filesOf([
      entry('a/b/src/index.ts', 'x'),
      entry('a/b/migrations/001.sql', 'y'),
      entry('a/b/README.md', 'z'),
      entry('a/outro/src/index.ts', 'w'),
      entry('a/b/src/infra/banco.ts', 'kit'),
      entry('a/b/src/node_modules/x.ts', 'dep'),
    ])
    expect(files).toEqual({ 'src/index.ts': 'x', 'migrations/001.sql': 'y' })
  })

  it('says what is wrong instead of sending part of it', async () => {
    expect(await readSubmission([entry('README.md', 'x')])).toEqual({ error: expect.stringContaining('src/index.ts') })
    const many = Array.from({ length: MAX_FILES }, (_, i) => entry(`src/f${i}.ts`, ''))
    expect(await readSubmission([entry('src/index.ts', ''), ...many])).toEqual({ error: expect.stringContaining(`limite é ${MAX_FILES}`) })
    const big: UploadEntry = { path: 'src/dados.ts', size: MAX_BYTES, read: async () => new Uint8Array() }
    expect(await readSubmission([entry('src/index.ts', 'x'), big])).toEqual({ error: expect.stringContaining('limite é 2 MB') })
    const binary: UploadEntry = { path: 'src/logo.ts', size: 2, read: async () => new Uint8Array([0xff, 0xfe]) }
    expect(await readSubmission([entry('src/index.ts', ''), binary])).toEqual({ error: 'src/logo.ts não é um arquivo de texto em UTF-8.' })
  })

  it('reads only the files it keeps', async () => {
    const read: string[] = []
    const spy = (path: string): UploadEntry => ({ path, size: 1, read: async () => (read.push(path), enc.encode('x')) })
    await readSubmission([spy('p/src/index.ts'), spy('p/node_modules/a/index.js'), spy('p/package.json')])
    expect(read).toEqual(['p/src/index.ts'])
  })

  it('refuses what is not a zip it can read', () => {
    expect(() => zipEntries(enc.encode('não sou zip'))).toThrow('não é um .zip válido')
    const locked = zip({ 'src/index.ts': 'x' })
    new DataView(locked.buffer).setUint16(locked.length - 22 - 46 - 12 + 8, 1, true) // central record's flags: encrypted
    expect(() => zipEntries(locked)).toThrow('criptografado')
  })
})
