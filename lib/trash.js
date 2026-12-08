/**
 * The plugin's own internal trash.
 *
 * Layout:
 *   $DSH_HOME/.trash/workspace-sessions/<entryId>/
 *     meta.json
 *     payload/session/...     the session log directory
 *     payload/workspace/...   the date folder, when one was linked
 *
 * One entry owns both halves, so a delete and a restore are atomic from the
 * user's point of view: either the session log and its folder go together, or
 * neither does. `meta.json` records both original paths; they are the only
 * restore targets, and they are re-validated before anything is moved.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { existsSync } from 'node:fs'
import { atomicWriteJson, dirBytes, isPathInside, movePath, readJson, readdirSafe, samePath } from './util.js'
import { isDateFolderName } from './naming.js'

const META_FILE = 'meta.json'
const SESSION_PAYLOAD = path.join('payload', 'session')
const WORKSPACE_PAYLOAD = path.join('payload', 'workspace')
let entrySeq = 0

function safeIdPart(value) {
  return String(value).replace(/[^A-Za-z0-9._-]/g, '_')
}

async function makeEntryId(paths, sessionId) {
  const part = safeIdPart(sessionId)
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const entryId = `${Date.now()}-${entrySeq++}-${part}`
    if (!existsSync(path.join(paths.trashRoot, entryId))) return entryId
  }
  throw new Error('trash-entry-id-exhausted')
}

function payloadOf(entryDir) {
  return {
    session: path.join(entryDir, SESSION_PAYLOAD),
    workspace: path.join(entryDir, WORKSPACE_PAYLOAD),
  }
}

async function rollback(from, to) {
  try {
    await movePath(from, to)
    return null
  } catch (error) {
    return String(error?.message ?? error)
  }
}

/**
 * Move one session log directory and its date folder into a single trash
 * entry. Either both moves succeed, or the already-moved half is put back.
 *
 * @param {object} paths
 * @param {{sessionId:string, sessionDir:string, workspaceDir?:string|null, cwd?:string, title?:string, createdAt?:number}} input
 */
export async function moveSessionWithFolderToTrash(paths, input) {
  const sessionId = String(input.sessionId)
  const sessionDir = path.resolve(String(input.sessionDir || ''))
  const workspaceDir = input.workspaceDir ? path.resolve(String(input.workspaceDir)) : null
  if (!sessionDir) throw new Error('missing-session-dir')
  if (workspaceDir && !isDateFolderName(path.basename(workspaceDir))) {
    throw new Error('invalid-workspace-folder')
  }

  await fs.mkdir(paths.trashRoot, { recursive: true })
  const entryId = await makeEntryId(paths, sessionId)
  const entryDir = path.join(paths.trashRoot, entryId)
  const payload = payloadOf(entryDir)
  await fs.mkdir(entryDir, { recursive: true })

  let sessionMoved = false
  let workspaceMoved = false
  try {
    await movePath(sessionDir, payload.session)
    sessionMoved = true
    if (workspaceDir) {
      await movePath(workspaceDir, payload.workspace)
      workspaceMoved = true
    }
    const meta = {
      version: 1,
      entryId,
      sessionId,
      title: String(input.title || ''),
      cwd: path.resolve(String(input.cwd || path.dirname(workspaceDir || sessionDir))),
      createdAt: Number(input.createdAt) || 0,
      deletedAt: Date.now(),
      sessionOriginalPath: sessionDir,
      workspaceOriginalPath: workspaceDir,
      workspaceFolder: workspaceDir ? path.basename(workspaceDir) : null,
    }
    await atomicWriteJson(path.join(entryDir, META_FILE), meta)
    return meta
  } catch (error) {
    const rollbackErrors = []
    if (workspaceMoved) {
      const failed = await rollback(payload.workspace, workspaceDir)
      if (failed) rollbackErrors.push(`workspace: ${failed}`)
    }
    if (sessionMoved) {
      const failed = await rollback(payload.session, sessionDir)
      if (failed) rollbackErrors.push(`session: ${failed}`)
    }
    if (rollbackErrors.length === 0) {
      await fs.rm(entryDir, { recursive: true, force: true }).catch(() => {})
    } else {
      error.rollbackErrors = rollbackErrors
    }
    throw error
  }
}

/** One trash entry, with enough detail for the settings page. */
export async function readTrashEntry(paths, entryId) {
  const dir = path.join(paths.trashRoot, entryId)
  const meta = await readJson(path.join(dir, META_FILE), null)
  const payload = payloadOf(dir)
  const sessionExists = existsSync(payload.session)
  const workspaceExists = existsSync(payload.workspace)
  let bytes = 0
  if (sessionExists) bytes += await dirBytes(payload.session)
  if (workspaceExists) bytes += await dirBytes(payload.workspace)
  const valid = Boolean(meta && typeof meta === 'object' && typeof meta.sessionId === 'string' && meta.sessionId)
  return {
    entryId,
    valid,
    sessionId: valid ? meta.sessionId : '',
    title: valid ? String(meta.title || '') : '',
    cwd: valid ? String(meta.cwd || '') : '',
    createdAt: valid ? Number(meta.createdAt) || 0 : 0,
    deletedAt: valid ? Number(meta.deletedAt) || 0 : 0,
    sessionOriginalPath: valid ? String(meta.sessionOriginalPath || '') : '',
    workspaceOriginalPath: valid && meta.workspaceOriginalPath ? String(meta.workspaceOriginalPath) : null,
    workspaceFolder: valid && meta.workspaceFolder ? String(meta.workspaceFolder) : null,
    sessionExists,
    workspaceExists,
    bytes,
  }
}

export async function listTrashEntries(paths) {
  const items = []
  for (const entry of await readdirSafe(paths.trashRoot)) {
    if (!entry.isDirectory()) continue
    items.push(await readTrashEntry(paths, entry.name))
  }
  items.sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0) || b.entryId.localeCompare(a.entryId, 'en'))
  return items
}

function invalidMeta(reason) {
  const error = new Error(`bad-meta:${reason}`)
  error.code = 'bad-meta'
  return error
}

function targetConflict(part) {
  const error = new Error(`target-exists:${part}`)
  error.code = 'target-exists'
  error.part = part
  return error
}

function missingPayload(part) {
  const error = new Error(`missing-payload:${part}`)
  error.code = 'missing-payload'
  error.part = part
  return error
}

/**
 * Restore one entry: the date folder and the session log go back to the
 * original paths recorded in meta.json. Any occupied target refuses the whole
 * restore instead of overwriting or half-restoring.
 */
export async function restoreTrashEntry(paths, entryId) {
  const id = String(entryId)
  if (path.basename(id) !== id) throw invalidMeta('entry-id')
  const entryDir = path.join(paths.trashRoot, id)
  const meta = await readJson(path.join(entryDir, META_FILE), null)
  if (!meta || typeof meta !== 'object') throw invalidMeta('missing')
  const sessionId = String(meta.sessionId || '')
  if (!sessionId) throw invalidMeta('session-id')

  const sessionOriginalPath = path.resolve(String(meta.sessionOriginalPath || ''))
  if (!sessionOriginalPath || !isPathInside(paths.sessionsRoot, sessionOriginalPath)) {
    throw invalidMeta('session-original-path')
  }

  const workspaceOriginalPath = meta.workspaceOriginalPath ? path.resolve(String(meta.workspaceOriginalPath)) : null
  if (workspaceOriginalPath) {
    const cwd = path.resolve(String(meta.cwd || ''))
    if (!cwd || !isDateFolderName(path.basename(workspaceOriginalPath)) || !samePath(path.dirname(workspaceOriginalPath), cwd)) {
      throw invalidMeta('workspace-original-path')
    }
  }

  if (existsSync(sessionOriginalPath)) throw targetConflict('session')
  if (workspaceOriginalPath && existsSync(workspaceOriginalPath)) throw targetConflict('workspace')

  const payload = payloadOf(entryDir)
  if (!existsSync(payload.session)) throw missingPayload('session')
  if (workspaceOriginalPath && !existsSync(payload.workspace)) throw missingPayload('workspace')

  let workspaceRestored = false
  try {
    if (workspaceOriginalPath) {
      await movePath(payload.workspace, workspaceOriginalPath)
      workspaceRestored = true
    }
    await movePath(payload.session, sessionOriginalPath)
  } catch (error) {
    if (workspaceRestored) {
      await rollback(workspaceOriginalPath, payload.workspace)
    }
    throw error
  }

  await fs.rm(entryDir, { recursive: true, force: true }).catch(() => {})
  return {
    entryId: id,
    sessionId,
    title: String(meta.title || ''),
    cwd: String(meta.cwd || ''),
    createdAt: Number(meta.createdAt) || 0,
    sessionOriginalPath,
    workspaceOriginalPath,
  }
}

/** Permanently remove entries. An empty list means "empty the whole trash". */
export async function purgeTrashEntries(paths, entryIds = []) {
  const targets =
    entryIds.length > 0
      ? entryIds.map(String).filter((id) => path.basename(id) === id)
      : (await readdirSafe(paths.trashRoot)).filter((entry) => entry.isDirectory()).map((entry) => entry.name)
  const purged = []
  const failed = []
  for (const entryId of targets) {
    try {
      await fs.rm(path.join(paths.trashRoot, entryId), { recursive: true, force: true })
      purged.push(entryId)
    } catch (error) {
      failed.push({ entryId, reason: String(error?.message ?? error) })
    }
  }
  return { purged, failed }
}
