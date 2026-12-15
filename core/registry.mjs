import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { parse } from 'yaml'
import { target } from './paths.mjs'
import profiles from '../catalog/profiles.json' with { type: 'json' }

const catalogRoot = path.resolve(import.meta.dirname, '../catalog')
const skillsDir = path.join(catalogRoot, 'skills')
const REGISTRY_LIFECYCLE = [
  'Discover',
  'Validate',
  'Register',
  'Enable',
  'Execute',
  'Monitor',
  'Update',
  'Disable',
  'Quarantine',
  'Remove'
]

function hashSkillDir(dirPath) {
  const files = {}
  for (const rel of fs.readdirSync(dirPath, { recursive: true }).sort()) {
    if (rel.includes('__pycache__') || rel.endsWith('.pyc')) continue
    const full = path.join(dirPath, rel)
    if (fs.statSync(full).isFile()) {
      files[rel.replaceAll('\\', '/')] = createHash('sha256').update(fs.readFileSync(full)).digest('hex')
    }
  }
  return createHash('sha256').update(JSON.stringify(files)).digest('hex')
}

function detectRuntimeReqs(skillPath) {
  const reqs = new Set(['node>=24.24.0'])
  for (const rel of fs.readdirSync(skillPath, { recursive: true })) {
    if (rel.endsWith('.py') || rel === 'requirements.txt') reqs.add('python>=3.12.16')
    if (rel.endsWith('.sh')) reqs.add('bash')
  }
  return [...reqs]
}

function detectLicense(skillPath, meta) {
  if (meta.license) return String(meta.license)
  for (const name of ['LICENSE', 'LICENSE.txt', 'LICENSE.md']) {
    if (fs.existsSync(path.join(skillPath, name))) return `See ${name}`
  }
  return 'Ple project terms (see NOTICE.md)'
}

export function loadRegistryState(workspace) {
  const stateFile = target(path.resolve(workspace), '.agk/state/registry.json')
  if (!fs.existsSync(stateFile)) {
    return { quarantined: {}, disabled: [], enabled: [], executionStats: {} }
  }
  try {
    return JSON.parse(fs.readFileSync(stateFile, 'utf8'))
  } catch {
    return { quarantined: {}, disabled: [], enabled: [], executionStats: {} }
  }
}

export function saveRegistryState(workspace, state) {
  const stateFile = target(path.resolve(workspace), '.agk/state/registry.json')
  fs.mkdirSync(path.dirname(stateFile), { recursive: true })
  const tmp = `${stateFile}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify({ ...state, updatedAt: new Date().toISOString() }, null, 2))
  fs.renameSync(tmp, stateFile)
}

export function buildRegistry(workspace = process.cwd(), { profile = 'full' } = {}) {
  const ws = path.resolve(workspace)
  const state = loadRegistryState(ws)
  const profileEntry = profiles[profile]
  const profileSet = profileEntry?.skills === '*' ? null : new Set(profileEntry?.skills || [])
  const records = []

  const dirs = fs.readdirSync(skillsDir).filter((d) => d.startsWith('agk-') && fs.existsSync(path.join(skillsDir, d, 'SKILL.md'))).sort()
  for (const id of dirs) {
    const skillPath = path.join(skillsDir, id)
    const skillMdPath = path.join(skillPath, 'SKILL.md')
    const raw = fs.readFileSync(skillMdPath, 'utf8')
    const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)
    const errors = []
    let meta = {}
    if (!fmMatch) {
      errors.push('Missing YAML frontmatter')
    } else {
      try {
        meta = parse(fmMatch[1]) || {}
      } catch (e) {
        errors.push('Invalid YAML frontmatter: ' + e.message)
      }
    }
    if (meta.name !== id) errors.push(`Name mismatch (${meta.name} != ${id})`)
    if (!meta.description || String(meta.description).length < 10) errors.push('Missing or too short description')

    const body = fmMatch ? raw.slice(fmMatch[0].length) : raw
    if (Buffer.byteLength(body) > 23500) errors.push('Body exceeds 23,500 bytes')

    const quarantinedInfo = state.quarantined?.[id] || null
    const installedInWs = fs.existsSync(target(ws, `.agk/plugin/skills/${id}/SKILL.md`)) ||
      fs.existsSync(target(ws, `.agents/plugins/antigravity-kit/skills/${id}/SKILL.md`))
    const enabledInProfile = profileSet ? profileSet.has(id) : true
    const explicitlyDisabled = (state.disabled || []).includes(id)
    const explicitlyEnabled = (state.enabled || []).includes(id)
    const enabled = !quarantinedInfo && !explicitlyDisabled && (explicitlyEnabled || installedInWs || enabledInProfile)

    let health = 'healthy'
    if (quarantinedInfo) health = 'quarantined'
    else if (errors.length) health = 'error'

    const descShort = String(meta.description || '').slice(0, 300)
    const tokenBudget = Math.ceil((id.length + descShort.length) / 4)

    records.push({
      id,
      name: meta.name || id,
      version: String(meta.metadata?.version || '1.0.0'),
      description: String(meta.description || ''),
      category: String(meta.category || 'utilities'),
      tags: Array.isArray(meta.keywords) ? meta.keywords : [],
      dependencies: Array.isArray(meta.requires) ? meta.requires : [],
      runtime: detectRuntimeReqs(skillPath),
      platforms: ['windows', 'linux'],
      enabled,
      permissions: meta['allowed-tools'] || ['workspace-read'],
      checksum: hashSkillDir(skillPath),
      health,
      lastValidation: new Date().toISOString(),
      errors,
      tokenBudget,
      license: detectLicense(skillPath, meta)
    })
  }

  return {
    lifecycleStages: REGISTRY_LIFECYCLE,
    total: records.length,
    healthy: records.filter((r) => r.health === 'healthy').length,
    quarantined: records.filter((r) => r.health === 'quarantined').length,
    errored: records.filter((r) => r.health === 'error').length,
    skills: records
  }
}

export function quarantineSkill(workspace, id, reason) {
  const reg = buildRegistry(workspace)
  if (!reg.skills.some((s) => s.id === id)) throw new Error('Unknown skill ' + id)
  const state = loadRegistryState(workspace)
  state.quarantined = state.quarantined || {}
  state.quarantined[id] = { reason: reason || 'Quarantined manually', at: new Date().toISOString() }
  saveRegistryState(workspace, state)
  return { ok: true, id, health: 'quarantined', reason: state.quarantined[id].reason }
}

export function unquarantineSkill(workspace, id) {
  const state = loadRegistryState(workspace)
  if (state.quarantined) delete state.quarantined[id]
  saveRegistryState(workspace, state)
  return { ok: true, id, health: 'healthy' }
}

export function recordSkillExecution(workspace, id, ok, ms) {
  const state = loadRegistryState(workspace)
  state.executionStats = state.executionStats || {}
  const prev = state.executionStats[id] || { runs: 0, failures: 0, lastDurationMs: 0 }
  state.executionStats[id] = {
    runs: prev.runs + 1,
    failures: prev.failures + (ok ? 0 : 1),
    lastDurationMs: Math.round(ms),
    lastRunAt: new Date().toISOString()
  }
  saveRegistryState(workspace, state)
  return state.executionStats[id]
}
