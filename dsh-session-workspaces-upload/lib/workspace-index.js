/**
 * Small durable index: sessionId -> the workspace folder created for it.
 *
 * The index is an accelerator, never the only source of truth. Every lookup
 * validates the folder and its `.dsh-session-link`; when the index is missing
 * or stale the plugin re-discovers the folder by scanning the workspace and
 * matching the link metadata.
 */
import { atomicWriteJson, readJson, withLock } from './util.js'

const VERSION = 1

function emptyIndex() {
  return { version: VERSION, sessions: {} }
}

function normalizeEntry(entry) {
  if (!entry || typeof entry !== 'object') return null
  if (typeof entry.folder !== 'string' || typeof entry.cwd !== 'string') return null
  return {
    folder: entry.folder,
    cwd: entry.cwd,
    createdAt: Number(entry.createdAt) || 0,
    linkedAt: Number(entry.linkedAt) || 0,
  }
}

/** @param {{indexFile:string}} paths */
export async function loadIndex(paths) {
  const raw = await readJson(paths.indexFile, null)
  if (!raw || typeof raw !== 'object' || raw.version !== VERSION || !raw.sessions || typeof raw.sessions !== 'object') {
    return emptyIndex()
  }
  const sessions = {}
  for (const [sessionId, entry] of Object.entries(raw.sessions)) {
    const normalized = normalizeEntry(entry)
    if (normalized) sessions[sessionId] = normalized
  }
  return { version: VERSION, sessions }
}

/** @param {{indexFile:string}} paths */
export async function getIndexEntry(paths, sessionId) {
  const index = await loadIndex(paths)
  return index.sessions[String(sessionId)] ?? null
}

/**
 * Read-modify-write the index under one lock. The mutator may be async.
 * @param {{indexFile:string}} paths
 * @param {(index: {version:number, sessions: Record<string, any>}) => any} mutate
 */
export async function updateIndex(paths, mutate) {
  return withLock(`index:${paths.indexFile}`, async () => {
    const index = await loadIndex(paths)
    const result = await mutate(index)
    await atomicWriteJson(paths.indexFile, index)
    return result
  })
}

export async function setIndexEntry(paths, sessionId, entry) {
  return updateIndex(paths, (index) => {
    index.sessions[String(sessionId)] = normalizeEntry(entry)
  })
}

export async function removeIndexEntry(paths, sessionId) {
  return updateIndex(paths, (index) => {
    delete index.sessions[String(sessionId)]
  })
}
