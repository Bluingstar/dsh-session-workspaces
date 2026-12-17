/**
 * dsh-session-workspaces · Host half
 *
 * Two responsibilities that always move together:
 *
 *  1. Give every new root session its own `YYYY-MM-DD-NN` folder inside the
 *     session's workspace, write `.dsh-session-link`, and inject one short
 *     system-prompt section telling the agent to keep intermediate artifacts
 *     there.
 *  2. Delete an archived session and its date folder together into this
 *     plugin's own internal trash, with one meta.json and one restore action.
 *
 * Archiving is deliberately absent from this file: it is the host's job, and
 * it must not touch workspace files.
 */
import path from 'node:path'
import { createPaths, dirBytes, isDirectory } from './lib/util.js'
import { indexSessionDirs } from './lib/session-dirs.js'
import { locateSessionFolder, ensureSessionFolder } from './lib/folders.js'
import { loadIndex, removeIndexEntry, setIndexEntry } from './lib/workspace-index.js'
import {
  listTrashEntries,
  moveSessionWithFolderToTrash,
  purgeTrashEntries,
  restoreTrashEntry,
} from './lib/trash.js'

const API_PATH = '/dsh-session-workspaces'
const MAX_BATCH = 2000
const NEW_SESSION_WINDOW_MS = 5 * 60 * 1000
const SECTION_NAME = 'session-workspace-folder'
const SECTION_ORDER = 9800
const ARCHIVE_TRASH_MODULE = 'dsh-archive-trash'

function warn(ctx, message, error) {
  const detail = error === undefined ? '' : `: ${String(error?.message ?? error)}`
  ctx.logger?.warn?.(`dsh-session-workspaces: ${message}${detail}`)
}

function isRootSession(session) {
  const header = session?.header
  if (!header) return false
  if (header.parentSession) return false
  if (header.origin === 'subagent') return false
  return true
}

function isFreshSession(session) {
  const createdAt = Number(session?.header?.createdAt) || 0
  return createdAt > 0 && Date.now() - createdAt <= NEW_SESSION_WINDOW_MS
}

function sessionCwd(ctx, session) {
  try {
    const service = ctx.get('workingDirectory')
    if (service && typeof service.get === 'function') {
      const dir = service.get(session)
      if (dir) return dir
    }
  } catch {
    /* fall back to the immutable header */
  }
  return session?.header?.cwd || ''
}

/**
 * Only a running agent blocks deletion. An idle live agent can remain in the
 * Host registry after a session was archived and the user switched away; it
 * is not "open" in any meaningful sense and must not leave the settings row
 * stuck on "打开中".
 */
function isAgentRunning(ctx, sessionId) {
  const agents = ctx.get('agents')
  if (!agents || typeof agents.get !== 'function') return false
  const agent = agents.get(sessionId)
  return agent?.status === 'running'
}

function guidanceText(folder) {
  return [
    '## Session workspace folder',
    '',
    `This session's workspace is \`${folder.cwd}\`.`,
    `Every intermediate artifact for this session belongs in \`${folder.folder}\`: scratch files, drafts, logs, generated assets, exports, and temporary outputs.`,
    '',
    'Create and work with those files under that folder instead of the workspace root or unrelated project directories. Keep the existing project structure intact; only results the user explicitly asks to place elsewhere should leave the folder.',
    '',
    'The folder contains a hidden `.dsh-session-link` file that ties it to this session. Do not delete or edit that file. When this session is deleted, its log and this folder move to DeepSeek Harness internal trash together.',
  ].join('\n')
}

async function archiveTrashActive(ctx, state) {
  const now = Date.now()
  if (now - state.conflictCache.at < 3000) return state.conflictCache.value

  let active = false
  try {
    const manager = ctx.get('pluginManager')
    if (manager && typeof manager.listPlugins === 'function') {
      const plugins = await manager.listPlugins()
      active =
        Array.isArray(plugins) &&
        plugins.some((plugin) => {
          if (!plugin || plugin.enabled !== true) return false
          const moduleName = String(plugin.moduleName ?? '')
          const entryId = String(plugin.entryId ?? '')
          return (
            moduleName === ARCHIVE_TRASH_MODULE ||
            moduleName.endsWith(`/${ARCHIVE_TRASH_MODULE}`) ||
            entryId.includes(ARCHIVE_TRASH_MODULE)
          )
        })
    }
  } catch (error) {
    warn(ctx, 'could not check for dsh-archive-trash', error)
  }

  state.conflictCache = { at: now, value: active, warned: state.conflictCache.warned }
  if (active && !state.conflictCache.warned) {
    state.conflictCache.warned = true
    ctx.logger?.warn?.(
      'dsh-session-workspaces: dsh-archive-trash is enabled. Both plugins own a session-deletion entry; disable one of them. Folder creation and deletion are paused until the conflict is resolved.',
    )
  }
  return active
}

async function readSessionHeaders(ctx) {
  const headers = new Map()
  const query = ctx.get('sessionQuery')
  if (!query || typeof query.listSessions !== 'function') return headers
  try {
    for (const record of await query.listSessions()) {
      const id = String(record?.header?.id ?? '')
      if (id) headers.set(id, record.header)
    }
  } catch (error) {
    warn(ctx, 'could not list session headers', error)
  }
  return headers
}

async function readTitles(ctx, ids) {
  const titles = new Map()
  if (ids.length === 0) return titles
  const query = ctx.get('sessionQuery')
  if (!query || typeof query.readTitleSnapshots !== 'function') return titles
  try {
    for (const result of await query.readTitleSnapshots(ids)) {
      if (result?.status === 'fulfilled') {
        titles.set(String(result.sessionId), result.value?.title?.title ?? '')
      }
    }
  } catch (error) {
    warn(ctx, 'could not read session titles', error)
  }
  return titles
}

async function ensureForSession(paths, session, cwd, allowCreate) {
  const createdAt = Number(session.header?.createdAt) || 0
  const candidates = []
  const seen = new Set()
  // Prefer the immutable header directory: a session that changed its working
  // directory later still owns the folder created where it started.
  for (const candidate of [session.header?.cwd, cwd]) {
    if (!candidate) continue
    const resolved = path.resolve(String(candidate))
    const key = process.platform === 'win32' ? resolved.toLowerCase() : resolved
    if (seen.has(key)) continue
    seen.add(key)
    candidates.push(resolved)
  }
  for (const candidate of candidates) {
    if (!(await isDirectory(candidate))) continue
    const folder = await ensureSessionFolder({
      paths,
      cwd: candidate,
      sessionId: String(session.id),
      createdAt,
      allowCreate,
    })
    if (folder) return folder
  }
  return null
}

function registerGuidance(ctx, state, agent, folder) {
  const id = String(agent.id)
  if (state.promptDisposers.has(id)) return
  const scoped = agent.ctx
  if (!scoped) return
  // Property access through the agent context keeps the section scoped to
  // that agent; SystemPrompt.section() reads the service's calling context.
  const systemPrompt = scoped.systemPrompt
  if (!systemPrompt || typeof systemPrompt.section !== 'function') return

  const register = () =>
    systemPrompt.section({
      name: SECTION_NAME,
      order: SECTION_ORDER,
      text: guidanceText(folder),
      interpolate: false,
    })

  // Register on the agent's own context so the section disappears with the
  // agent; keep the disposer so a plugin unload also removes it.
  const disposer =
    agent.ctx && typeof agent.ctx.effect === 'function'
      ? agent.ctx.effect(register, `session-workspaces: prompt ${id}`)
      : register()
  if (typeof disposer === 'function') state.promptDisposers.set(id, disposer)
}

async function handleSessionCreated(ctx, paths, state, session) {
  try {
    if (!isRootSession(session)) return
    if (!isFreshSession(session)) return
    if (await archiveTrashActive(ctx, state)) return
    const cwd = sessionCwd(ctx, session)
    if (!cwd) return
    const task = ensureForSession(paths, session, cwd, true).catch((error) => {
      warn(ctx, 'could not create the session workspace folder', error)
      return null
    })
    state.pendingFolders.set(String(session.id), task)
    void task.finally(() => {
      if (state.pendingFolders.get(String(session.id)) === task) state.pendingFolders.delete(String(session.id))
    })
  } catch (error) {
    warn(ctx, 'session/created handler failed', error)
  }
}

async function handleAgentCreated(ctx, paths, state, payload) {
  const agent = payload?.agent
  if (!agent?.id) return
  try {
    const sessions = ctx.get('sessions')
    const session =
      agent.session ??
      (sessions && typeof sessions.get === 'function' ? sessions.get(agent.id) : undefined)
    if (!session || !isRootSession(session)) return
    if (await archiveTrashActive(ctx, state)) return

    let folder = state.pendingFolders.get(String(agent.id))
    if (folder) folder = await folder
    if (!folder) {
      folder = await ensureForSession(paths, session, sessionCwd(ctx, session), payload?.source === 'startup').catch((error) => {
        warn(ctx, 'could not resolve the session workspace folder', error)
        return null
      })
    }
    if (folder) registerGuidance(ctx, state, agent, folder)
  } catch (error) {
    // Never fail agent creation because workspace bookkeeping failed.
    warn(ctx, 'agent/created handler failed', error)
  }
}

async function listArchived(ctx, paths, conflict) {
  const registry = ctx.get('workspaceRegistry')
  if (!registry) {
    return { items: [], missingRegistry: true, prunedOrphans: 0, conflict: conflict ? { plugin: ARCHIVE_TRASH_MODULE } : null }
  }
  const archivedIds = [...(registry.archivedSessionIds ?? [])].map(String)
  const sessionDirs = await indexSessionDirs(paths.sessionsRoot)
  const headers = await readSessionHeaders(ctx)
  const titles = await readTitles(ctx, archivedIds)
  const index = await loadIndex(paths)
  const items = []
  const orphans = []

  for (const sessionId of archivedIds) {
    const sessionDir = sessionDirs.get(sessionId)
    if (!sessionDir) {
      orphans.push(sessionId)
      continue
    }
    const cwd = headers.get(sessionId)?.cwd || index.sessions[sessionId]?.cwd || ''
    let folder = null
    try {
      folder = await locateSessionFolder({ paths, sessionId, cwd, indexEntry: index.sessions[sessionId] })
    } catch (error) {
      warn(ctx, `could not locate the folder for ${sessionId}`, error)
    }
    let bytes = 0
    try {
      bytes += await dirBytes(sessionDir)
    } catch {}
    if (folder) {
      try {
        bytes += await dirBytes(folder.folder)
      } catch {}
    }
    items.push({
      sessionId,
      title: titles.get(sessionId) ?? '',
      cwd,
      createdAt: Number(headers.get(sessionId)?.createdAt) || Number(index.sessions[sessionId]?.createdAt) || 0,
      sessionDir,
      folder: folder?.folderName ?? null,
      folderPath: folder?.folder ?? null,
      folderExists: Boolean(folder),
      linkedFolder: index.sessions[sessionId]?.folder ?? null,
      running: isAgentRunning(ctx, sessionId),
      bytes,
    })
  }

  for (const sessionId of orphans) {
    try {
      await registry.unarchiveSession(sessionId)
    } catch {}
  }

  items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
  return {
    items,
    missingRegistry: false,
    prunedOrphans: orphans.length,
    conflict: conflict ? { plugin: ARCHIVE_TRASH_MODULE } : null,
  }
}

async function deleteSessions(ctx, paths, sessionIds) {
  const registry = ctx.get('workspaceRegistry')
  if (!registry) throw new Error('no-workspace-registry')

  const asked = sessionIds.slice(0, MAX_BATCH).map(String)
  const archived = new Set([...(registry.archivedSessionIds ?? [])].map(String))
  const sessionDirs = await indexSessionDirs(paths.sessionsRoot)
  const headers = await readSessionHeaders(ctx)
  const titles = await readTitles(ctx, asked)
  const index = await loadIndex(paths)
  const moved = []
  const failed = []
  let workspaceSkipped = 0

  for (const sessionId of asked) {
    if (!archived.has(sessionId)) {
      failed.push({ sessionId, reason: 'not-archived' })
      continue
    }
    if (isAgentRunning(ctx, sessionId)) {
      failed.push({ sessionId, reason: 'session-running' })
      continue
    }
    const sessionDir = sessionDirs.get(sessionId)
    if (!sessionDir) {
      failed.push({ sessionId, reason: 'session-log-missing' })
      continue
    }

    const cwd = headers.get(sessionId)?.cwd || index.sessions[sessionId]?.cwd || ''
    let folder = null
    try {
      folder = await locateSessionFolder({ paths, sessionId, cwd, indexEntry: index.sessions[sessionId] })
    } catch (error) {
      warn(ctx, `could not locate the folder for ${sessionId}`, error)
    }
    const workspaceDir = folder?.folder ?? null
    if (!workspaceDir) workspaceSkipped += 1

    try {
      const meta = await moveSessionWithFolderToTrash(paths, {
        sessionId,
        sessionDir,
        workspaceDir,
        cwd: folder?.cwd || cwd,
        title: titles.get(sessionId) ?? '',
        createdAt: Number(headers.get(sessionId)?.createdAt) || 0,
      })
      moved.push({
        sessionId,
        entryId: meta.entryId,
        folder: workspaceDir ? path.basename(workspaceDir) : null,
        workspaceSkipped: !workspaceDir,
      })
      try {
        await removeIndexEntry(paths, sessionId)
      } catch (error) {
        warn(ctx, `could not remove the folder index entry for ${sessionId}`, error)
      }
      try {
        await registry.unarchiveSession(sessionId)
      } catch (error) {
        warn(ctx, `could not unarchive trashed session ${sessionId}`, error)
      }
      try {
        ctx.emit('api-session/removed', sessionId)
      } catch {}
    } catch (error) {
      failed.push({
        sessionId,
        reason: String(error?.message ?? error),
        ...(error?.rollbackErrors ? { rollbackErrors: error.rollbackErrors } : {}),
      })
    }
  }

  if (moved.length > 0) await refreshSessionList(ctx)
  return { moved, failed, truncated: sessionIds.length > asked.length, workspaceSkipped }
}

async function restoreSessions(ctx, paths, entryIds) {
  const restored = []
  const failed = []
  const registry = ctx.get('workspaceRegistry')
  for (const entryId of entryIds.map(String)) {
    try {
      const result = await restoreTrashEntry(paths, entryId)
      if (result.workspaceOriginalPath) {
        try {
          await setIndexEntry(paths, result.sessionId, {
            folder: result.workspaceOriginalPath,
            cwd: result.cwd,
            createdAt: result.createdAt,
            linkedAt: Date.now(),
          })
        } catch (error) {
          warn(ctx, `could not restore the folder index entry for ${result.sessionId}`, error)
        }
      }
      if (registry) {
        try {
          await registry.unarchiveSession(result.sessionId)
        } catch {}
      }
      const summary = {
        sessionId: result.sessionId,
        updatedAt: result.createdAt || Date.now(),
        agentAvailable: false,
        formatStatus: 'current',
        running: false,
        blank: false,
        ...(result.cwd ? { cwd: result.cwd } : {}),
      }
      try {
        ctx.emit('api-session/added', summary)
      } catch {}
      restored.push({ entryId, sessionId: result.sessionId })
    } catch (error) {
      failed.push({ entryId, reason: String(error?.message ?? error) })
    }
  }
  if (restored.length > 0) await refreshSessionList(ctx)
  return { restored, failed }
}

async function refreshSessionList(ctx) {
  const sessions = ctx.get('sessions')
  if (sessions) {
    for (const method of ['refresh', 'reload', 'list']) {
      if (typeof sessions[method] !== 'function') continue
      try {
        await sessions[method]()
        return true
      } catch {}
    }
  }
  const query = ctx.get('sessionQuery')
  if (query && typeof query.listSessions === 'function') {
    try {
      await query.listSessions()
      return true
    } catch {}
  }
  return false
}

// ── HTTP ──────────────────────────────────────────────────────────────────

function sendJson(res, status, body) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body))
}

async function readBody(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const raw = Buffer.concat(chunks).toString('utf8')
  if (!raw.trim()) return {}
  try {
    return JSON.parse(raw)
  } catch {
    return {}
  }
}

/**
 * Local-only trust fence: same origin, loopback address, no cross-site marker.
 * Non-loopback requests are delegated to the host's own connection fence when
 * that capability exists; otherwise they are refused.
 */
function rejectRequest(ctx, req) {
  let authority
  try {
    authority = new URL(`http://${String(req.headers.host ?? '')}`)
  } catch {
    return 403
  }
  const hostname = authority.hostname.toLowerCase()
  const isLoopback =
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname === '::1' ||
    /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)

  const origin = req.headers.origin
  if (typeof origin === 'string' && origin && origin !== 'null') {
    let originUrl
    try {
      originUrl = new URL(origin)
    } catch {
      return 403
    }
    if (originUrl.host.toLowerCase() !== authority.host.toLowerCase()) return 403
  }
  if (String(req.headers['sec-fetch-site'] ?? '').toLowerCase() === 'cross-site') return 403
  if (isLoopback) return null

  const connection = ctx.get('connection')
  const fence = connection && connection.requestRejection
  if (typeof fence === 'function') {
    try {
      const code = fence.call(connection, req)
      if (code === undefined || code === null || code === false) return null
      return typeof code === 'number' ? code : 403
    } catch {
      return 403
    }
  }
  return 403
}

function createHandler(ctx, paths, state) {
  return async (req, res) => {
    const rejected = rejectRequest(ctx, req)
    if (rejected !== null) return sendJson(res, rejected, { ok: false, error: 'forbidden' })

    let body = {}
    if (String(req.method ?? 'GET').toUpperCase() === 'POST') {
      try {
        body = await readBody(req)
      } catch {
        body = {}
      }
    }
    const action = String(
      body.action ?? new URL(req.url ?? '/', 'http://x').searchParams.get('action') ?? 'list',
    )

    try {
      const conflict = await archiveTrashActive(ctx, state)
      switch (action) {
        case 'list': {
          const archived = await listArchived(ctx, paths, conflict)
          const trash = await listTrashEntries(paths)
          return sendJson(res, 200, { ok: true, ...archived, trash })
        }
        case 'delete': {
          if (conflict) return sendJson(res, 409, { ok: false, error: 'conflict' })
          let ids = Array.isArray(body.sessionIds) ? body.sessionIds.map(String) : []
          if (body.all === true) {
            const registry = ctx.get('workspaceRegistry')
            ids = [...(registry?.archivedSessionIds ?? [])].map(String)
          }
          if (ids.length === 0) return sendJson(res, 400, { ok: false, error: 'empty-selection' })
          const result = await deleteSessions(ctx, paths, ids)
          return sendJson(res, 200, { ok: true, ...result })
        }
        case 'restore': {
          const entryIds = Array.isArray(body.entryIds) ? body.entryIds.map(String) : []
          if (entryIds.length === 0) return sendJson(res, 400, { ok: false, error: 'empty-selection' })
          const result = await restoreSessions(ctx, paths, entryIds)
          return sendJson(res, 200, { ok: true, ...result })
        }
        case 'purge': {
          const entryIds = Array.isArray(body.entryIds) ? body.entryIds.map(String) : []
          const result = await purgeTrashEntries(paths, entryIds)
          return sendJson(res, 200, { ok: true, ...result })
        }
        default:
          return sendJson(res, 400, { ok: false, error: `unknown-action:${action}` })
      }
    } catch (error) {
      warn(ctx, `API action ${action} failed`, error)
      return sendJson(res, 500, { ok: false, error: String(error?.message ?? error) })
    }
  }
}

// ── Plugin entry ──────────────────────────────────────────────────────────

/**
 * @param {object} ctx Cordis root context
 * @param {{dshHome?: string}} [config] `dshHome` is for the standalone self-test only
 */
export function apply(ctx, config = {}) {
  const paths = createPaths(config?.dshHome)
  const state = {
    pendingFolders: new Map(),
    promptDisposers: new Map(),
    conflictCache: { at: 0, value: false, warned: false },
  }

  ctx.effect(
    () => () => {
      for (const dispose of state.promptDisposers.values()) {
        try {
          dispose()
        } catch {}
      }
      state.promptDisposers.clear()
      state.pendingFolders.clear()
    },
    'session-workspaces: cleanup',
  )

  ctx.on('session/created', (session) => {
    void handleSessionCreated(ctx, paths, state, session)
  })

  ctx.on('agent/created', async (payload) => {
    await handleAgentCreated(ctx, paths, state, payload)
  })

  ctx.on('agent/disposed', ({ agent }) => {
    if (agent?.id) state.promptDisposers.delete(String(agent.id))
  })

  ctx.inject(['webServer'], (scoped) => {
    const server = scoped.webServer
    const handler = createHandler(ctx, paths, state)
    scoped.effect(
      () => server.register({ kind: 'exact', path: API_PATH, handler: (req, res) => void handler(req, res) }),
      'session-workspaces: http',
    )
  })
}

export const __test = {
  deleteSessions,
  restoreSessions,
  listArchived,
  guidanceText,
  isRootSession,
}
