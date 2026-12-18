import { describe, expect, it } from 'vitest'
import { OFICINA_KEYS, forgetOficina } from './legacy'

function memoryStorage(entries: Record<string, string>) {
  const kept = new Map(Object.entries(entries))
  return { kept, removeItem: (key: string) => void kept.delete(key) }
}

describe('forgetOficina', () => {
  it("removes the Oficina's keys, the Gemini key included, and keeps the career's", async () => {
    const storage = memoryStorage({
      ...Object.fromEntries(OFICINA_KEYS.map((k) => [k, 'x'])),
      'gargalo:results': '{}',
    })
    await forgetOficina(storage)
    expect([...storage.kept.keys()]).toEqual(['gargalo:results'])
  })

  it("deletes only the projects' databases", async () => {
    const deleted: string[] = []
    const idb = {
      databases: () => Promise.resolve([{ name: '/pglite/gargalo-projeto-loja' }, { name: '/pglite/outro' }, {}]),
      deleteDatabase: (name: string) => {
        deleted.push(name)
        return {} as IDBOpenDBRequest
      },
    }
    await forgetOficina(memoryStorage({}), idb)
    expect(deleted).toEqual(['/pglite/gargalo-projeto-loja'])
  })

  it('still clears storage where the browser cannot list databases', async () => {
    const storage = memoryStorage({ 'gargalo:gemini-key': 'k' })
    await forgetOficina(storage, { deleteDatabase: () => ({}) as IDBOpenDBRequest })
    expect(storage.kept.size).toBe(0)
  })
})
