// The Oficina left the game (#315). What it kept in the browser leaves with it: its projects, the
// review answers, a Gemini key the player typed (a secret no screen shows anymore) and each
// project's PGlite database in IndexedDB. The career's results stay; their `oficina:` and
// `projeto:` entries no longer count toward XP.

export const OFICINA_KEYS = ['gargalo:oficina:projetos', 'gargalo:aprendido', 'gargalo:gemini-key']
/** PGlite's `idb://gargalo-projeto-<id>` lives in IndexedDB under this name. */
const PROJECT_DB = '/pglite/gargalo-projeto-'

type Databases = Pick<IDBFactory, 'deleteDatabase'> & { databases?: () => Promise<{ name?: string }[]> }

/** Removes what the Oficina stored; safe to run on every start, and a no-op once done. */
export async function forgetOficina(storage: Pick<Storage, 'removeItem'>, idb?: Databases): Promise<void> {
  for (const key of OFICINA_KEYS) {
    try {
      storage.removeItem(key)
    } catch {
      // Storage blocked: nothing of the Oficina's could be read either.
    }
  }
  // `databases()` is missing in older browsers: their projects' databases stay, unread.
  const found = (await idb?.databases?.().catch(() => [])) ?? []
  for (const { name } of found) if (name?.startsWith(PROJECT_DB)) idb!.deleteDatabase(name)
}
