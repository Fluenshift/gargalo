import { PGlite } from '@electric-sql/pglite'
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { majorOf, openDev } from './devDb'

// A saved dev database is a folder here (IndexedDB in the browser): one made once, with a row, copied for each test.
let root: string
let saved: string
let major: string
beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'gargalo-devdb-'))
  saved = join(root, 'salvo')
  const pg = await PGlite.create(saved)
  await pg.exec(`CREATE TABLE produtos (nome text); INSERT INTO produtos VALUES ('vela')`)
  major = majorOf(pg)!
  await pg.close()
}, 60_000)
afterAll(() => rmSync(root, { recursive: true, force: true }))

let copies = 0
const copy = () => {
  const dir = join(root, `copia-${++copies}`)
  cpSync(saved, dir, { recursive: true })
  return dir
}
const names = async (pg: PGlite) => (await pg.query<{ nome: string }>('SELECT nome FROM produtos')).rows.map((r) => r.nome)

describe('a project’s dev database', () => {
  it('reads the Postgres major version that made the files, the same in memory and in a folder', async () => {
    expect(major).toMatch(/^\d+$/)
    const memory = await PGlite.create()
    expect(majorOf(memory)).toBe(major)
    await memory.close()
  })

  it('opens one its own version saved, rows and all', async () => {
    const { pg, remade } = await openDev(copy(), major)
    expect(remade).toBe(false)
    expect(await names(pg)).toEqual(['vela'])
    await pg.close()
  })

  it('makes again, empty, one another version saved, as a database from pglite 0.5 (PostgreSQL 18) is to 0.6', async () => {
    const dir = copy()
    writeFileSync(join(dir, 'PG_VERSION'), `${Number(major) - 1}\n`)
    const { pg, remade } = await openDev(dir, major)
    expect(remade).toBe(true)
    expect((await pg.query(`SELECT to_regclass('produtos') AS t`)).rows).toEqual([{ t: null }])
    await pg.exec(`CREATE TABLE produtos (nome text); INSERT INTO produtos VALUES ('nova')`)
    expect(await names(pg)).toEqual(['nova'])
    await pg.close()
    expect(readFileSync(join(dir, 'PG_VERSION'), 'utf8').trim()).toBe(major)
  })

  it('leaves one it can’t open for another reason as it is, and throws that failure', async () => {
    const dir = copy()
    rmSync(join(dir, 'global', 'pg_control'))
    await expect(openDev(dir, major)).rejects.toThrow()
    expect(readFileSync(join(dir, 'PG_VERSION'), 'utf8').trim()).toBe(major)
    expect(existsSync(join(dir, 'base'))).toBe(true)
  })
})
