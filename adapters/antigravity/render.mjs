import fs from 'node:fs'
import path from 'node:path'
import { parse, stringify } from 'yaml'
import { target } from '../../core/paths.mjs'
import profiles from '../../catalog/profiles.json' with { type: 'json' }
import { createHash } from 'node:crypto'

function loadPackagingExcludes() {
  const incPath = path.resolve(import.meta.dirname, '../../packaging/include.json')
  if (!fs.existsSync(incPath)) return []
  try {
    return JSON.parse(fs.readFileSync(incPath, 'utf8')).exclude || []
  } catch {
    return []
  }
}

const defaultSrc = path.resolve(import.meta.dirname, '../../catalog')
export const skills = fs.readdirSync(path.join(defaultSrc, 'skills'))
  .filter((x) => x.startsWith('agk-') && fs.existsSync(path.join(defaultSrc, 'skills', x, 'SKILL.md')))
  .sort()

export const profileNames = Object.keys(profiles)

export function resolveSelectedSkills({ profile = 'core', disabled = [], enabled = [], catalogDir = defaultSrc } = {}) {
  const catalogSkills = catalogDir === defaultSrc
    ? skills
    : fs.readdirSync(path.join(catalogDir, 'skills'))
        .filter((x) => x.startsWith('agk-') && fs.existsSync(path.join(catalogDir, 'skills', x, 'SKILL.md')))
        .sort()
  if (!Object.hasOwn(profiles, profile)) throw Error('Unknown profile: ' + profile)
  for (const x of [...disabled, ...enabled]) {
    if (!catalogSkills.includes(x)) throw Error('Unknown skill ' + x)
  }
  const baseList = profiles[profile].skills === '*' ? catalogSkills : profiles[profile].skills
  return [...new Set(baseList.concat(enabled).filter((x) => !disabled.includes(x)))].sort()
}

export function render(dest, { profile = 'core', disabled = [], enabled = [], catalogDir = defaultSrc } = {}) {
  const src = path.resolve(catalogDir)
  const selectedList = resolveSelectedSkills({ profile, disabled, enabled, catalogDir: src })
  const selected = new Set(selectedList)
  if (fs.existsSync(dest)) throw Error('Expected a new output directory')
  fs.mkdirSync(dest, { recursive: true })
  dest = path.resolve(dest)
  const files = {}

  const packagingExcludes = loadPackagingExcludes()

  function write(f, b) {
    const out = target(dest, f)
    fs.mkdirSync(path.dirname(out), { recursive: true })
    fs.writeFileSync(out, b, { flag: 'wx' })
    files[f] = createHash('sha256').update(b).digest('hex')
  }

  function* walk(folder = '') {
    for (const e of fs.readdirSync(path.join(src, folder), { withFileTypes: true })) {
      if (e.name === '__pycache__' || e.name.endsWith('.pyc')) continue
      if (folder === '' && e.name === 'profiles.json') continue
      if (folder === 'skills' && e.name.startsWith('agk-') && !selected.has(e.name)) continue
      const file = path.join(folder, e.name)
      if (e.isSymbolicLink()) throw Error('Unsafe catalog link')
      if (e.isDirectory()) yield* walk(file)
      else yield file
    }
  }

  for (const file of walk()) {
    const f = file.replaceAll('\\', '/')
    const full = target(src, f)
    if (!fs.statSync(full).isFile() || packagingExcludes.includes('catalog/' + f)) continue
    const [group, id] = f.split('/')
    if (group === 'skills' && id.startsWith('agk-') && !selected.has(id)) continue

    let bytes = fs.readFileSync(full)
    if (group === 'rules' || group === 'agents' || f.endsWith('/SKILL.md')) {
      const s = bytes.toString('utf8')
      const front = s.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/)
      const attrs = front ? parse(front[1]) : {}
      let body = s.slice(front?.[0].length || 0)
      const slug = path.basename(id, '.md')
      const description = String(attrs.description || slug.replaceAll('-', ' ')).split('Examples:')[0].trim().slice(0, 300)

      let meta
      if (group === 'rules') {
        const trigger = ['always_on', 'model_decision', 'glob', 'manual'].includes(attrs.trigger)
          ? attrs.trigger
          : (slug === 'agk-overview' || slug === 'overview' ? 'always_on' : 'model_decision')
        meta = { trigger, description }
      } else if (group === 'agents') {
        const model = ['inherit', 'flash_lite', 'flash', 'pro'].includes(attrs.model) ? attrs.model : 'inherit'
        meta = { name: slug, description, model, subagent: true }
      } else {
        if (attrs.name !== id) throw Error('Skill ID mismatch: ' + f)
        meta = { name: id, description }
      }

      if (Buffer.byteLength(body) > 23500) {
        const extra = path.posix.dirname(f) + '/references/agk-full-guide.md'
        write(extra, body)
        body = '# ' + slug + '\n\n' + description + '\n\nRead [the detailed guide](references/agk-full-guide.md) before use.\n'
      }
      bytes = Buffer.from('---\n' + stringify(meta, { lineWidth: 0 }) + '---\n' + body)
    }
    write(f, bytes)
  }

  return { files, selected: selectedList }
}
