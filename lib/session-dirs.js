/**
 * Resolve session ids to their on-disk log directories without re-implementing
 * the persistence backend's cwd encoding.
 *
 * Layout (JSONL persistence):
 *   $DSH_HOME/sessions/<encoded-cwd>/<sessionId>/session.<n>.jsonl[.zstd]
 *
 * The encoded-cwd segment is a backend detail. Building one sessionId -> dir
 * index costs two directory listings and keeps the plugin working if the
 * backend changes that encoding.
 */
import path from 'node:path'
import { readdirSafe } from './util.js'

const SESSION_LOG_RE = /^session\..+\.jsonl(\.zstd)?$/

/**
 * @param {string} sessionsRoot
 * @returns {Promise<Map<string, string>>} sessionId -> absolute session directory
 */
export async function indexSessionDirs(sessionsRoot) {
  const index = new Map()
  for (const cwdEntry of await readdirSafe(sessionsRoot)) {
    if (!cwdEntry.isDirectory()) continue
    const cwdPath = path.join(sessionsRoot, cwdEntry.name)
    for (const sessionEntry of await readdirSafe(cwdPath)) {
      if (!sessionEntry.isDirectory()) continue
      const dir = path.join(cwdPath, sessionEntry.name)
      const files = await readdirSafe(dir)
      if (!files.some((file) => file.isFile() && SESSION_LOG_RE.test(file.name))) continue
      index.set(sessionEntry.name, dir)
    }
  }
  return index
}

export { SESSION_LOG_RE }
