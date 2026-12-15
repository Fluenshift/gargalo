// Opening a project's dev database, kept between visits (in IndexedDB in the browser), when another Postgres saved it.

import { PGlite } from '@electric-sql/pglite'

type Files = PGlite['Module']['FS']

const PGDATA = PGlite.paths.PGDATA

/** The Postgres major version that made the database files `pg` sees, e.g. `19` (their PG_VERSION); undefined when there are none. */
export function majorOf(pg: PGlite): string | undefined {
  try {
    return String(pg.Module.FS.readFile(`${PGDATA}/PG_VERSION`, { encoding: 'utf8' })).trim()
  } catch {
    return undefined
  }
}

/** A project's dev database, and whether it had to be made again. */
export interface DevDb {
  pg: PGlite
  /** Another Postgres version had saved it, and this one can't open its files: they were deleted, so its rows are gone. */
  remade: boolean
}

/**
 * Opens the database saved at `dataDir` (e.g. `idb://gargalo-projeto-<id>`). Postgres only starts on files its own major version made,
 * `major`: pglite 0.5 ran PostgreSQL 18, 0.6 runs 19. Files another version made are deleted and the database is made again, empty;
 * the project's own files (migrations included) are kept elsewhere. Any other failure is thrown as it came, the files left as they are.
 */
export async function openDev(dataDir: string, major: string): Promise<DevDb> {
  const pg = new PGlite(dataDir)
  try {
    await pg.waitReady
    return { pg, remade: false }
  } catch (err) {
    try {
      // A start that failed leaves its storage open.
      await pg.fs?.closeFs()
    } catch {
      // Nothing was left open.
    }
    if (!(await deleteOtherVersion(dataDir, major).catch(() => false))) throw err
    return { pg: await PGlite.create(dataDir), remade: true }
  }
}

/** Deletes the files at `dataDir` when another major version made them, without starting Postgres on them; true when it did. */
async function deleteOtherVersion(dataDir: string, major: string): Promise<boolean> {
  const files = await PGlite.create({ dataDir, noInitDb: true })
  try {
    const saved = majorOf(files)
    if (saved === undefined || saved === major) return false
    // Through PGlite's own file system, which writes the deletion back to wherever the files are kept (IndexedDB too).
    empty(files.Module.FS, PGDATA)
    await files.syncToFs()
    return true
  } finally {
    await files.close()
  }
}

function empty(fs: Files, dir: string) {
  for (const name of fs.readdir(dir)) {
    if (name === '.' || name === '..') continue
    const path = `${dir}/${name}`
    if (fs.isDir(fs.lstat(path).mode)) {
      empty(fs, path)
      fs.rmdir(path)
    } else fs.unlink(path)
  }
}
