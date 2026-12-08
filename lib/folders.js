/**
 * Creating and locating the per-session date folder inside a workspace.
 *
 * Discovery order:
 *   1. the plugin index entry, validated against the folder and its link;
 *   2. a scan of the workspace's date folders, matching `.dsh-session-link`;
 *   3. creation, only when the caller allows it (a brand-new session).
 *
 * A missing folder is never silently recreated for an existing index entry:
 * if the user deleted the folder by hand, the deletion path must treat that as
 * "nothing to move", not resurrect the folder behind their back.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { isDateFolderName, nextDateFolderName } from './naming.js'
import { findLinkedFolder, readLink, writeLink } from './links.js'
import { getIndexEntry, loadIndex, setIndexEntry } from './workspace-index.js'
import { isDirectory, readdirSafe, samePath, withLock } from './util.js'

function lockKey(cwd) {
  const resolved = path.resolve(cwd)
  return `folder:${process.platform === 'win32' ? resolved.toLowerCase() : resolved}`
}

function descriptor({ sessionId, folder, cwd, entry }) {
  return {
    sessionId,
    folder: path.resolve(folder),
    folderName: path.basename(folder),
    cwd: path.resolve(cwd),
    createdAt: Number(entry?.createdAt) || 0,
    linkedAt: Number(entry?.linkedAt) || 0,
  }
}

/**
 * Locate the folder already linked to `sessionId`, without creating anything.
 *
 * @param {{paths:object, sessionId:string, cwd?:string, indexEntry?:object|null}} input
 * @returns {Promise<object|null>}
 */
export async function locateSessionFolder({ paths, sessionId, cwd, indexEntry }) {
  const id = String(sessionId)
  const entry = indexEntry === undefined ? await getIndexEntry(paths, id) : indexEntry
  const searched = new Set()

  if (entry?.folder && entry?.cwd) {
    const folder = path.resolve(entry.folder)
    const parent = path.dirname(folder)
    if (
      isDateFolderName(path.basename(folder)) &&
      (await isDirectory(folder)) &&
      (await isDirectory(parent)) &&
      samePath(parent, entry.cwd)
    ) {
      const link = await readLink(folder)
      if (link?.sessionId === id) return descriptor({ sessionId: id, folder, cwd: parent, entry })
    }
  }

  for (const candidate of [entry?.cwd, cwd]) {
    if (!candidate) continue
    const workspace = path.resolve(candidate)
    if (searched.has(workspace.toLowerCase())) continue
    searched.add(workspace.toLowerCase())
    if (!(await isDirectory(workspace))) continue
    const folder = await findLinkedFolder(workspace, id)
    if (!folder) continue
    const linkedAt = Date.now()
    const nextEntry = { folder, cwd: workspace, createdAt: entry?.createdAt || 0, linkedAt }
    // Adopt an orphaned folder after a reinstall or a lost index.
    await setIndexEntry(paths, id, nextEntry).catch(() => {})
    return descriptor({ sessionId: id, folder, cwd: workspace, entry: nextEntry })
  }

  return null
}

/**
 * Ensure a brand-new session has its own date folder.
 *
 * @param {{paths:object, cwd:string, sessionId:string, createdAt?:number, allowCreate?:boolean, now?:Date}} input
 * @returns {Promise<object|null>} the descriptor, or null when creation is not allowed/possible
 */
export async function ensureSessionFolder({ paths, cwd, sessionId, createdAt = 0, allowCreate = true, now = new Date() }) {
  const raw = String(cwd || '').trim()
  if (!raw) return null
  const workspace = path.resolve(raw)
  if (!(await isDirectory(workspace))) return null

  return withLock(lockKey(workspace), async () => {
    const existing = await locateSessionFolder({ paths, sessionId, cwd: workspace })
    if (existing) return existing

    // An index entry that no longer resolves means the user removed the
    // folder. Do not recreate it; deletion will skip it silently.
    if (!allowCreate) return null
    if (await getIndexEntry(paths, sessionId)) return null

    const names = (await readdirSafe(workspace)).filter((entry) => entry.isDirectory()).map((entry) => entry.name)
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const folderName = nextDateFolderName(names, now)
      const folder = path.join(workspace, folderName)
      try {
        // Non-recursive: an unexpected pre-existing path is a conflict, not a merge.
        await fs.mkdir(folder)
      } catch (error) {
        if (error?.code === 'EEXIST') {
          names.push(folderName)
          continue
        }
        throw error
      }
      try {
        const linkedAt = Date.now()
        const created = Number(createdAt) || linkedAt
        await writeLink(folder, {
          sessionId: String(sessionId),
          workspace,
          createdAt: new Date(created).toISOString(),
        })
        await setIndexEntry(paths, sessionId, { folder, cwd: workspace, createdAt: created, linkedAt })
        return descriptor({
          sessionId: String(sessionId),
          folder,
          cwd: workspace,
          entry: { folder, cwd: workspace, createdAt: created, linkedAt },
        })
      } catch (error) {
        await fs.rm(folder, { recursive: true, force: true }).catch(() => {})
        throw error
      }
    }
    throw new Error('folder-name-exhausted')
  })
}

/** Read-only view used by list/delete: index entry plus the folder it names. */
export async function describeSessionFolder({ paths, sessionId, cwd }) {
  const index = await loadIndex(paths)
  const entry = index.sessions[String(sessionId)] ?? null
  const found = await locateSessionFolder({ paths, sessionId, cwd, indexEntry: entry })
  return { entry, folder: found }
}
