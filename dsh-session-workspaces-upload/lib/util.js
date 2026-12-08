/**
 * Shared filesystem helpers for dsh-session-workspaces.
 *
 * Nothing in this module talks to Cordis or DeepSeek Harness, so the whole
 * file can be exercised by the standalone self-test.
 */
import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/** Resolve the DSH home used by the running Host. */
export function defaultDshHome() {
  return process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
}

/**
 * @param {string} [dshHome]
 * @returns {{home:string, sessionsRoot:string, trashRoot:string, stateDir:string, indexFile:string}}
 */
export function createPaths(dshHome = defaultDshHome()) {
  const home = path.resolve(dshHome)
  return {
    home,
    sessionsRoot: path.join(home, 'sessions'),
    trashRoot: path.join(home, '.trash', 'workspace-sessions'),
    stateDir: path.join(home, '.dsh-session-workspaces'),
    indexFile: path.join(home, '.dsh-session-workspaces', 'index.json'),
  }
}

/** readdir that treats a missing or unreadable directory as empty. */
export async function readdirSafe(dir) {
  try {
    return await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return []
  }
}

export async function isDirectory(target) {
  try {
    return (await fs.stat(target)).isDirectory()
  } catch {
    return false
  }
}

/** Recursively sum file sizes; unreadable entries are skipped. */
export async function dirBytes(dir) {
  let total = 0
  for (const entry of await readdirSafe(dir)) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      total += await dirBytes(full)
    } else if (entry.isFile()) {
      try {
        total += (await fs.stat(full)).size
      } catch {
        /* a racing delete must not break the size report */
      }
    }
  }
  return total
}

export async function readJson(file, fallback = null) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'))
  } catch {
    return fallback
  }
}

/** Write JSON through a same-directory temp file so readers never see half a file. */
export async function atomicWriteJson(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`
  await fs.writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  try {
    await fs.rename(tmp, file)
  } catch (error) {
    await fs.rm(tmp, { force: true }).catch(() => {})
    throw error
  }
}

/**
 * Move a file or directory, falling back to copy+remove when rename cannot
 * cross filesystems. Workspace folders and $DSH_HOME often live on different
 * Windows volumes, so the fallback is a first-class path, not an edge case.
 *
 * @returns {Promise<'rename'|'copy'>}
 */
export async function movePath(source, target) {
  await fs.mkdir(path.dirname(target), { recursive: true })
  try {
    await fs.rename(source, target)
    return 'rename'
  } catch (error) {
    if (error?.code !== 'EXDEV') throw error
  }
  await fs.cp(source, target, {
    recursive: true,
    errorOnExist: true,
    force: false,
    preserveTimestamps: true,
  })
  try {
    await fs.rm(source, { recursive: true, force: true })
    return 'copy'
  } catch (error) {
    // Keep the original authoritative: remove the unfinished copy.
    await fs.rm(target, { recursive: true, force: true }).catch(() => {})
    throw error
  }
}

/** True when `child` is strictly below `parent` (both resolved). */
export function isPathInside(parent, child) {
  const relative = path.relative(path.resolve(parent), path.resolve(child))
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)
}

/** True when both paths name the same directory, case-insensitively on Windows. */
export function samePath(a, b) {
  const left = path.resolve(String(a || ''))
  const right = path.resolve(String(b || ''))
  return process.platform === 'win32' ? left.toLowerCase() === right.toLowerCase() : left === right
}

export function exists(target) {
  return existsSync(target)
}

/** Serialize asynchronous work under one key (for example one workspace folder). */
const locks = new Map()
export function withLock(key, task) {
  const previous = locks.get(key) ?? Promise.resolve()
  const current = previous.catch(() => {}).then(task)
  const tail = current.catch(() => {}).finally(() => {
    if (locks.get(key) === tail) locks.delete(key)
  })
  locks.set(key, tail)
  return current
}
