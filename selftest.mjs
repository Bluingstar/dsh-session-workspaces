/**
 * Standalone self-test. Uses only temporary directories; never touches the
 * real $DSH_HOME or the user's workspaces.
 *
 *   node selftest.mjs
 */
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { createPaths } from './lib/util.js'
import { dateStamp, nextDateFolderName } from './lib/naming.js'
import { ensureSessionFolder, locateSessionFolder } from './lib/folders.js'
import { getIndexEntry } from './lib/workspace-index.js'
import { readLink } from './lib/links.js'
import {
  listTrashEntries,
  moveSessionWithFolderToTrash,
  purgeTrashEntries,
  restoreTrashEntry,
} from './lib/trash.js'
import { apply, __test } from './index.js'

const tests = []
function test(name, run) {
  tests.push({ name, run })
}

async function makeEnv() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-session-workspaces-'))
  const home = path.join(root, 'home')
  const workspace = path.join(root, 'workspace')
  await fs.mkdir(home, { recursive: true })
  await fs.mkdir(workspace, { recursive: true })
  return { root, home, workspace, paths: createPaths(home) }
}

async function withEnv(run) {
  const env = await makeEnv()
  try {
    await run(env)
  } finally {
    await fs.rm(env.root, { recursive: true, force: true }).catch(() => {})
  }
}

async function makeSessionDir(env, sessionId) {
  const dir = path.join(env.paths.sessionsRoot, '--D-workspace--', sessionId)
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(path.join(dir, 'session.v4.jsonl.zstd'), 'fake-session-log')
  return dir
}

function makeSession(workspace, id = 'session-test') {
  return {
    id,
    header: {
      id,
      createdAt: Date.now(),
      cwd: workspace,
      isSeeded: false,
    },
  }
}

function makeHostContext({ workspace, session, archived = [], pluginManager, agents } = {}) {
  const archivedSet = new Set(archived.map(String))
  const events = []
  const listeners = new Map()
  const services = {
    workingDirectory: { get: () => workspace },
    sessions: {
      get: (id) => (session && id === session.id ? session : undefined),
      list: () => [],
    },
    agents: agents ?? { get: () => undefined },
    pluginManager: pluginManager ?? { listPlugins: async () => [] },
    sessionQuery: {
      listSessions: async () => (session ? [{ header: session.header, live: false, persisted: true }] : []),
      readTitleSnapshots: async (ids) =>
        ids.map((sessionId) => ({
          sessionId,
          status: 'fulfilled',
          value: { title: { title: `title-${sessionId}` } },
        })),
    },
    workspaceRegistry: {
      get archivedSessionIds() {
        return [...archivedSet]
      },
      unarchiveSession: async (sessionId) => {
        archivedSet.delete(String(sessionId))
      },
    },
  }
  const ctx = {
    get: (name) => services[name],
    on(name, fn) {
      const list = listeners.get(name) ?? []
      list.push(fn)
      listeners.set(name, list)
    },
    inject(deps, callback) {
      if (deps.every((name) => services[name])) callback(ctx)
    },
    effect(fn) {
      const disposer = fn()
      return disposer
    },
    emit(name, ...args) {
      events.push([name, ...args])
    },
    logger: { warn() {} },
  }
  return { ctx, listeners, events, archivedSet }
}

function makeAgentContext() {
  const sections = []
  return {
    sections,
    systemPrompt: {
      section(section) {
        sections.push(section)
        return () => {}
      },
    },
    effect(fn) {
      return fn()
    },
  }
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 25))

// ── tests ────────────────────────────────────────────────────────────────

test('date-folder names increment per day and reset on a new day', () => {
  const now = new Date(2026, 11, 8, 12, 0, 0)
  assert.equal(dateStamp(now), '2026-12-08')
  assert.equal(
    nextDateFolderName(['2026-12-08-01', '2026-12-08-03', '2026-12-07-09', 'notes', '2026-12-08-02'], now),
    '2026-12-08-04',
  )
  assert.equal(nextDateFolderName(['2026-12-08-01'], new Date(2026, 11, 9, 1)), '2026-12-09-01')
  assert.equal(nextDateFolderName(['2026-12-08-99'], now), '2026-12-08-100')
})

test('creating a folder writes the link and the index, and is idempotent', async () => {
  await withEnv(async (env) => {
    const first = await ensureSessionFolder({
      paths: env.paths,
      cwd: env.workspace,
      sessionId: 's1',
      createdAt: Date.now(),
      now: new Date(2026, 11, 8, 12),
    })
    assert.ok(first)
    assert.equal(first.folderName, '2026-12-08-01')
    const link = await readLink(first.folder)
    assert.equal(link.sessionId, 's1')
    assert.equal(link.workspace, env.workspace)

    const again = await ensureSessionFolder({
      paths: env.paths,
      cwd: env.workspace,
      sessionId: 's1',
      allowCreate: true,
      now: new Date(2026, 11, 8, 12),
    })
    assert.equal(again.folder, first.folder)

    const second = await ensureSessionFolder({
      paths: env.paths,
      cwd: env.workspace,
      sessionId: 's2',
      now: new Date(2026, 11, 8, 12),
    })
    assert.equal(second.folderName, '2026-12-08-02')
  })
})

test('concurrent session starts never collide', async () => {
  await withEnv(async (env) => {
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        ensureSessionFolder({
          paths: env.paths,
          cwd: env.workspace,
          sessionId: `p${index}`,
          now: new Date(2026, 11, 8, 12),
        }),
      ),
    )
    assert.equal(new Set(results.map((item) => item.folderName)).size, 8)
  })
})

test('a lost index is repaired by scanning links', async () => {
  await withEnv(async (env) => {
    const created = await ensureSessionFolder({
      paths: env.paths,
      cwd: env.workspace,
      sessionId: 's1',
      now: new Date(2026, 11, 8, 12),
    })
    await fs.rm(env.paths.indexFile, { force: true })
    assert.equal(await getIndexEntry(env.paths, 's1'), null)

    const found = await locateSessionFolder({ paths: env.paths, sessionId: 's1', cwd: env.workspace })
    assert.equal(found.folder, created.folder)
    assert.equal((await getIndexEntry(env.paths, 's1')).folder, created.folder)
  })
})

test('a manually deleted folder is not recreated for an existing session', async () => {
  await withEnv(async (env) => {
    const created = await ensureSessionFolder({
      paths: env.paths,
      cwd: env.workspace,
      sessionId: 's1',
      now: new Date(2026, 11, 8, 12),
    })
    await fs.rm(created.folder, { recursive: true, force: true })

    const again = await ensureSessionFolder({
      paths: env.paths,
      cwd: env.workspace,
      sessionId: 's1',
      allowCreate: true,
      now: new Date(2026, 11, 8, 12),
    })
    assert.equal(again, null)
  })
})

test('delete moves the session log and its folder into one entry, restore brings both back', async () => {
  await withEnv(async (env) => {
    const sessionId = 's1'
    const sessionDir = await makeSessionDir(env, sessionId)
    const folder = await ensureSessionFolder({
      paths: env.paths,
      cwd: env.workspace,
      sessionId,
      now: new Date(2026, 11, 8, 12),
    })
    await fs.writeFile(path.join(folder.folder, 'draft.txt'), 'artifact')

    const meta = await moveSessionWithFolderToTrash(env.paths, {
      sessionId,
      sessionDir,
      workspaceDir: folder.folder,
      cwd: env.workspace,
      title: 'Demo',
      createdAt: Date.now(),
    })
    assert.equal(meta.sessionOriginalPath, sessionDir)
    assert.equal(meta.workspaceOriginalPath, folder.folder)
    assert.equal(existsSync(sessionDir), false)
    assert.equal(existsSync(folder.folder), false)

    const entries = await listTrashEntries(env.paths)
    assert.equal(entries.length, 1)
    assert.equal(entries[0].valid, true)
    assert.equal(entries[0].sessionExists, true)
    assert.equal(entries[0].workspaceExists, true)
    assert.ok(entries[0].bytes > 0)

    const restored = await restoreTrashEntry(env.paths, entries[0].entryId)
    assert.equal(restored.sessionId, sessionId)
    assert.equal(existsSync(sessionDir), true)
    assert.equal(existsSync(path.join(folder.folder, 'draft.txt')), true)
    assert.equal(existsSync(path.join(env.paths.trashRoot, entries[0].entryId)), false)
  })
})

test('missing workspace folder: session-only delete succeeds and restore restores only the log', async () => {
  await withEnv(async (env) => {
    const sessionId = 's1'
    const sessionDir = await makeSessionDir(env, sessionId)
    const meta = await moveSessionWithFolderToTrash(env.paths, {
      sessionId,
      sessionDir,
      workspaceDir: null,
      cwd: env.workspace,
      title: 'No folder',
    })
    assert.equal(meta.workspaceOriginalPath, null)
    assert.equal(meta.workspaceFolder, null)
    const entries = await listTrashEntries(env.paths)
    assert.equal(entries[0].workspaceExists, false)
    await restoreTrashEntry(env.paths, entries[0].entryId)
    assert.equal(existsSync(sessionDir), true)
  })
})

test('restore refuses an occupied target and leaves the entry intact', async () => {
  await withEnv(async (env) => {
    const sessionId = 's1'
    const sessionDir = await makeSessionDir(env, sessionId)
    const folder = await ensureSessionFolder({
      paths: env.paths,
      cwd: env.workspace,
      sessionId,
      now: new Date(2026, 11, 8, 12),
    })
    await moveSessionWithFolderToTrash(env.paths, {
      sessionId,
      sessionDir,
      workspaceDir: folder.folder,
      cwd: env.workspace,
    })
    const entries = await listTrashEntries(env.paths)

    await fs.mkdir(folder.folder, { recursive: true })
    await assert.rejects(() => restoreTrashEntry(env.paths, entries[0].entryId), /target-exists:workspace/)
    assert.equal(existsSync(path.join(env.paths.trashRoot, entries[0].entryId)), true)
    assert.equal(existsSync(sessionDir), false)
  })
})

test('purge removes selected entries and can empty the trash', async () => {
  await withEnv(async (env) => {
    for (const sessionId of ['s1', 's2']) {
      const sessionDir = await makeSessionDir(env, sessionId)
      await moveSessionWithFolderToTrash(env.paths, {
        sessionId,
        sessionDir,
        workspaceDir: null,
        cwd: env.workspace,
      })
    }
    assert.equal((await listTrashEntries(env.paths)).length, 2)
    const entries = await listTrashEntries(env.paths)
    const result = await purgeTrashEntries(env.paths, [entries[0].entryId])
    assert.equal(result.purged.length, 1)
    assert.equal((await listTrashEntries(env.paths)).length, 1)
    await purgeTrashEntries(env.paths, [])
    assert.equal((await listTrashEntries(env.paths)).length, 0)
  })
})

test('move and restore keep both halves when the workspace sits outside the state directory', async () => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-session-workspaces-home-'))
  const workspace = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-session-workspaces-workspace-'))
  try {
    const paths = createPaths(home)
    const sessionId = 'session-cross'
    const sessionDir = path.join(paths.sessionsRoot, '--D-cross--', sessionId)
    await fs.mkdir(sessionDir, { recursive: true })
    await fs.writeFile(path.join(sessionDir, 'session.v4.jsonl.zstd'), 'fake-session-log')
    const folder = await ensureSessionFolder({
      paths,
      cwd: workspace,
      sessionId,
      now: new Date(2026, 11, 8, 12),
    })
    await fs.writeFile(path.join(folder.folder, 'artifact.txt'), 'artifact')

    const meta = await moveSessionWithFolderToTrash(paths, {
      sessionId,
      sessionDir,
      workspaceDir: folder.folder,
      cwd: workspace,
    })
    assert.equal(existsSync(folder.folder), false)
    const entries = await listTrashEntries(paths)
    assert.equal(entries[0].entryId, meta.entryId)
    assert.equal(entries[0].sessionExists, true)
    assert.equal(entries[0].workspaceExists, true)
    await restoreTrashEntry(paths, meta.entryId)
    assert.equal(existsSync(path.join(folder.folder, 'artifact.txt')), true)
    assert.equal(existsSync(path.join(sessionDir, 'session.v4.jsonl.zstd')), true)
  } finally {
    await fs.rm(home, { recursive: true, force: true }).catch(() => {})
    await fs.rm(workspace, { recursive: true, force: true }).catch(() => {})
  }
})

test('host delete/restore path moves both and emits the session-list events', async () => {
  await withEnv(async (env) => {
    const session = makeSession(env.workspace, 'session-host')
    const sessionDir = await makeSessionDir(env, session.id)
    const folder = await ensureSessionFolder({
      paths: env.paths,
      cwd: env.workspace,
      sessionId: session.id,
      now: new Date(2026, 11, 8, 12),
    })
    const { ctx, events, archivedSet } = makeHostContext({
      workspace: env.workspace,
      session,
      archived: [session.id],
    })

    const deleted = await __test.deleteSessions(ctx, env.paths, [session.id])
    assert.equal(deleted.moved.length, 1)
    assert.equal(deleted.failed.length, 0)
    assert.equal(existsSync(sessionDir), false)
    assert.equal(existsSync(folder.folder), false)
    assert.equal(archivedSet.has(session.id), false)
    assert.ok(events.some(([name]) => name === 'api-session/removed'))

    const entries = await listTrashEntries(env.paths)
    const restored = await __test.restoreSessions(ctx, env.paths, [entries[0].entryId])
    assert.equal(restored.restored.length, 1)
    assert.equal(existsSync(sessionDir), true)
    assert.equal(existsSync(folder.folder), true)
    assert.ok(events.some(([name]) => name === 'api-session/added'))
  })
})

test('host delete skips a missing folder silently and still moves the log', async () => {
  await withEnv(async (env) => {
    const session = makeSession(env.workspace, 'session-missing-folder')
    const sessionDir = await makeSessionDir(env, session.id)
    const { ctx } = makeHostContext({ workspace: env.workspace, session, archived: [session.id] })

    const result = await __test.deleteSessions(ctx, env.paths, [session.id])
    assert.equal(result.moved.length, 1)
    assert.equal(result.failed.length, 0)
    assert.equal(result.workspaceSkipped, 1)
    assert.equal(existsSync(sessionDir), false)
    const entries = await listTrashEntries(env.paths)
    assert.equal(entries[0].workspaceOriginalPath, null)
  })
})

test('host refuses to delete a non-archived session', async () => {
  await withEnv(async (env) => {
    const session = makeSession(env.workspace, 'session-live')
    await makeSessionDir(env, session.id)
    const { ctx } = makeHostContext({ workspace: env.workspace, session, archived: [] })
    const result = await __test.deleteSessions(ctx, env.paths, [session.id])
    assert.equal(result.moved.length, 0)
    assert.equal(result.failed[0].reason, 'not-archived')
  })
})

test('an idle live agent does not keep an archived session stuck on "running"', async () => {
  await withEnv(async (env) => {
    const session = makeSession(env.workspace, 'session-idle-agent')
    const sessionDir = await makeSessionDir(env, session.id)
    const folder = await ensureSessionFolder({
      paths: env.paths,
      cwd: env.workspace,
      sessionId: session.id,
      now: new Date(2026, 11, 8, 12),
    })
    const { ctx } = makeHostContext({
      workspace: env.workspace,
      session,
      archived: [session.id],
      agents: { get: (id) => (id === session.id ? { id, status: 'idle' } : undefined) },
    })

    const listed = await __test.listArchived(ctx, env.paths, false)
    assert.equal(listed.items.length, 1)
    assert.equal(listed.items[0].running, false)

    const result = await __test.deleteSessions(ctx, env.paths, [session.id])
    assert.equal(result.moved.length, 1)
    assert.equal(result.failed.length, 0)
    assert.equal(existsSync(sessionDir), false)
    assert.equal(existsSync(folder.folder), false)
  })
})

test('a running agent still blocks deleting its archived session', async () => {
  await withEnv(async (env) => {
    const session = makeSession(env.workspace, 'session-running-agent')
    const sessionDir = await makeSessionDir(env, session.id)
    const { ctx } = makeHostContext({
      workspace: env.workspace,
      session,
      archived: [session.id],
      agents: { get: (id) => (id === session.id ? { id, status: 'running' } : undefined) },
    })

    const listed = await __test.listArchived(ctx, env.paths, false)
    assert.equal(listed.items.length, 1)
    assert.equal(listed.items[0].running, true)

    const result = await __test.deleteSessions(ctx, env.paths, [session.id])
    assert.equal(result.moved.length, 0)
    assert.equal(result.failed[0].reason, 'session-running')
    assert.equal(existsSync(sessionDir), true)
  })
})

test('session/created + agent/created create the folder and inject one prompt section', async () => {
  await withEnv(async (env) => {
    const session = makeSession(env.workspace, 'session-prompt')
    const { ctx, listeners } = makeHostContext({ workspace: env.workspace, session })
    apply(ctx, { dshHome: env.home })

    for (const listener of listeners.get('session/created') ?? []) listener(session)
    await tick()

    const agentCtx = makeAgentContext()
    const agent = { id: session.id, ctx: agentCtx }
    for (const listener of listeners.get('agent/created') ?? []) await listener({ agent, source: 'startup' })

    assert.equal(agentCtx.sections.length, 1)
    assert.equal(agentCtx.sections[0].name, 'session-workspace-folder')
    assert.match(agentCtx.sections[0].text, /Session workspace folder/)
    assert.match(agentCtx.sections[0].text, /\.dsh-session-link/)
    // Archiving must never be an input to folder movement.
    assert.equal(listeners.has('workspace/session-archived'), false)

    const directories = (await fs.readdir(env.workspace, { withFileTypes: true })).filter((entry) => entry.isDirectory())
    assert.equal(directories.length, 1)
    const link = await readLink(path.join(env.workspace, directories[0].name))
    assert.equal(link.sessionId, session.id)
  })
})

test('an enabled dsh-archive-trash pauses folder creation and injection', async () => {
  await withEnv(async (env) => {
    const session = makeSession(env.workspace, 'session-conflict')
    const { ctx, listeners } = makeHostContext({
      workspace: env.workspace,
      session,
      pluginManager: {
        listPlugins: async () => [
          {
            entryId: 'include:dsh-archive-trash',
            moduleName: 'dsh-archive-trash',
            enabled: true,
            fiberPhase: 'active',
          },
        ],
      },
    })
    apply(ctx, { dshHome: env.home })

    for (const listener of listeners.get('session/created') ?? []) listener(session)
    await tick()

    const agentCtx = makeAgentContext()
    for (const listener of listeners.get('agent/created') ?? []) {
      await listener({ agent: { id: session.id, ctx: agentCtx }, source: 'startup' })
    }

    assert.equal(agentCtx.sections.length, 0)
    const directories = (await fs.readdir(env.workspace, { withFileTypes: true })).filter((entry) => entry.isDirectory())
    assert.equal(directories.length, 0)
  })
})

test('client buttons use the theme foreground token instead of hard-coded white text', async () => {
  const source = await fs.readFile(new URL('./client.js', import.meta.url), 'utf8')
  assert.match(source, /\.sw-btn\.primary\{[^}]*color:var\(--dsw-alias-label-primary-foreground\)/)
  assert.ok(!source.includes('color:#fff'))
})

test('the prompt text names both the workspace and the folder', () => {
  const text = __test.guidanceText({ cwd: 'D:\\work', folder: 'D:\\work\\2026-12-08-01' })
  assert.match(text, /D:\\work/)
  assert.match(text, /2026-12-08-01/)
})

// ── runner ───────────────────────────────────────────────────────────────

let failed = 0
for (const { name, run } of tests) {
  try {
    await run()
    console.log(`ok   ${name}`)
  } catch (error) {
    failed += 1
    console.error(`FAIL ${name}`)
    console.error(error)
  }
}

console.log('')
if (failed > 0) {
  console.error(`${failed} of ${tests.length} test(s) failed`)
  process.exitCode = 1
} else {
  console.log(`all ${tests.length} tests passed`)
}
