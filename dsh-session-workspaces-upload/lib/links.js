/**
 * The `.dsh-session-link` metadata file inside every date folder.
 *
 * It is deliberately tiny and human-readable: the folder belongs to exactly
 * one session, and the file records that session id so a workspace can be
 * re-linked even after the plugin's own index is lost.
 */
import path from 'node:path'
import { atomicWriteJson, readdirSafe, readJson } from './util.js'
import { isDateFolderName } from './naming.js'

export const LINK_FILE = '.dsh-session-link'

/** @returns {Promise<{version:number, sessionId:string, workspace:string, createdAt:string}|null>} */
export async function readLink(folder) {
  const raw = await readJson(path.join(folder, LINK_FILE), null)
  if (!raw || typeof raw !== 'object') return null
  const sessionId = typeof raw.sessionId === 'string' ? raw.sessionId.trim() : ''
  if (!sessionId) return null
  return {
    version: Number(raw.version) || 1,
    sessionId,
    workspace: typeof raw.workspace === 'string' ? raw.workspace : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
  }
}

export async function writeLink(folder, link) {
  await atomicWriteJson(path.join(folder, LINK_FILE), {
    version: 1,
    sessionId: link.sessionId,
    workspace: link.workspace,
    createdAt: link.createdAt,
  })
}

/**
 * Find the newest date folder under `cwd` whose link points at `sessionId`.
 * Only direct children are considered: a date folder is never nested.
 */
export async function findLinkedFolder(cwd, sessionId) {
  const wanted = String(sessionId)
  const candidates = []
  for (const entry of await readdirSafe(cwd)) {
    if (!entry.isDirectory() || !isDateFolderName(entry.name)) continue
    candidates.push(entry.name)
  }
  candidates.sort((a, b) => b.localeCompare(a, 'en'))
  for (const name of candidates) {
    const folder = path.join(cwd, name)
    const link = await readLink(folder)
    if (link?.sessionId === wanted) return folder
  }
  return null
}
