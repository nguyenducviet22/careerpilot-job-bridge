import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'

/**
 * Resolve the CareerPilot data root (`<workspaceRoot>/careerpilot`).
 * @param {{ workspaceRoot?: string | null }} [config]
 * @param {any} [exec]
 */
export function resolveWorkspaceRoot(config = {}, exec = undefined) {
  return config?.workspaceRoot || exec?.agent?.session?.header?.cwd || process.cwd()
}

/**
 * Atomic file store scoped strictly inside `<workspaceRoot>/careerpilot/`.
 * @param {{ workspaceRoot?: string | null }} [config]
 * @param {any} [exec]
 */
export function createStore(config = {}, exec = undefined) {
  const root = path.resolve(resolveWorkspaceRoot(config, exec), 'careerpilot')

  const abs = (rel) => {
    const p = path.resolve(root, rel)
    if (p !== root && !p.startsWith(root + path.sep)) {
      throw new Error('path escapes careerpilot/')
    }
    return p
  }

  const readText = async (rel, fallback = null) => {
    try {
      return await fs.readFile(abs(rel), 'utf8')
    } catch (e) {
      if (e.code === 'ENOENT') return fallback
      throw e
    }
  }

  /** Atomic write: write temp file next to target, then rename over it. */
  const writeText = async (rel, text) => {
    const p = abs(rel)
    await fs.mkdir(path.dirname(p), { recursive: true })
    const tmp = `${p}.${crypto.randomUUID()}.tmp`
    await fs.writeFile(tmp, text, 'utf8')
    await fs.rename(tmp, p)
  }

  return {
    root,
    abs,
    readText,
    writeText,
    readJson: async (rel, fallback = null) => {
      const text = await readText(rel, null)
      return text === null ? fallback : JSON.parse(text)
    },
    writeJson: (rel, value) => writeText(rel, JSON.stringify(value, null, 2) + '\n'),
    listDirs: async (rel) => {
      try {
        const entries = await fs.readdir(abs(rel), { withFileTypes: true })
        return entries.filter((e) => e.isDirectory()).map((e) => e.name)
      } catch (e) {
        if (e.code === 'ENOENT') return []
        throw e
      }
    },
  }
}
