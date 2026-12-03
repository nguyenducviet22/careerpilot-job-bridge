import fs from 'node:fs'
import path from 'node:path'

/** Load `skills/<name>/SKILL.md` files into DSH skill objects. */
export function loadSkills(root, provider) {
  const skills = []
  if (!fs.existsSync(root)) return skills
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const file = path.join(root, entry.name, 'SKILL.md')
    if (!fs.existsSync(file)) continue
    const raw = fs.readFileSync(file, 'utf8')
    const m = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n?/.exec(raw)
    if (!m) throw new Error(`${file}: missing YAML front matter`)
    const meta = {}
    for (const line of m[1].split(/\r?\n/)) {
      const kv = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line)
      if (kv) meta[kv[1]] = kv[2].trim().replace(/^(['"])(.*)\1/, '$2')
    }
    skills.push({
      name: meta.name,
      description: meta.description,
      content: raw.slice(m[0].length).trim(),
      path: file,
      source: 'runtime',
      provider,
      resourceBase: { kind: 'directory', path: path.dirname(file) },
    })
  }
  return skills
}
