import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { target } from './paths.mjs'
import profiles from '../catalog/profiles.json' with { type: 'json' }

const validProfiles = Object.keys(profiles)
const keys = [
  'schemaVersion',
  'platform',
  'profile',
  'scope',
  'paths',
  'privacyBlock',
  'enabled',
  'disabled',
  'hooks',
  'telemetry',
  'trustedKeys',
  '$schema'
]

function validate(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw Error('Expected config object')
  for (const [k, v] of Object.entries(obj)) {
    if (!keys.includes(k) || v == null) throw Error('Invalid option ' + k)
    if (k === 'schemaVersion' && v !== 1) throw Error('Invalid schemaVersion')
    if (k === 'platform' && !['local', 'antigravity'].includes(v)) throw Error('Invalid platform')
    if (k === 'profile' && !validProfiles.includes(v)) throw Error('Invalid profile')
    if (k === 'scope' && !['workspace', 'user'].includes(v)) throw Error('Invalid scope')
    if (k === 'privacyBlock' && v !== true) throw Error('Invalid privacyBlock')
    if (['disabled', 'enabled'].includes(k) && (!Array.isArray(v) || v.some((x) => typeof x !== 'string' || !/^agk-[a-z0-9-]+$/.test(x)))) {
      throw Error('Invalid skills')
    }
    if (k === 'paths' && (typeof v !== 'object' || Array.isArray(v) || Object.entries(v).some(([a, b]) => !['docs', 'plans'].includes(a) || typeof b !== 'string' || !/^[a-z0-9_-]+$/i.test(b)))) {
      throw Error('Invalid paths')
    }
    if (k === 'hooks' && (typeof v !== 'object' || Array.isArray(v))) throw Error('Invalid hooks')
    if (k === 'telemetry' && (typeof v !== 'object' || Array.isArray(v))) throw Error('Invalid telemetry')
    if (k === 'trustedKeys' && (!Array.isArray(v) || v.some((x) => typeof x !== 'string'))) throw Error('Invalid trustedKeys')
  }
}

export function redactConfigValue(value) {
  const clone = structuredClone(value)
  if (Array.isArray(clone.trustedKeys)) {
    clone.trustedKeys = clone.trustedKeys.map((k) => path.basename(k))
  }
  return clone
}

export function config(dir, flags = {}, env = process.env, home = os.homedir()) {
  const load = (base, file) => {
    const loc = target(base, '.agk/' + file + '.json')
    if (!fs.existsSync(loc)) return {}
    const input = JSON.parse(fs.readFileSync(loc, 'utf8').replace(/^\uFEFF/, ''))
    validate(input)
    return input
  }

  let globalCfg = {}
  const globalPath = env.AGK_GLOBAL_CONFIG || (process.platform === 'win32'
    ? path.join(env.ProgramData || 'C:\\ProgramData', 'agk', 'config.json')
    : '/etc/agk/config.json')
  if (globalPath && fs.existsSync(globalPath)) {
    globalCfg = JSON.parse(fs.readFileSync(globalPath, 'utf8').replace(/^\uFEFF/, ''))
    validate(globalCfg)
  }

  const user = load(home, 'config')
  const project = load(dir, 'config')
  const local = load(dir, 'config.local')

  const vars = {}
  for (const k of ['platform', 'profile', 'scope']) {
    const ev = env['AGK_' + k.toUpperCase()]
    if (ev) vars[k] = ev
  }
  validate(flags)
  validate(vars)

  const platform = Object.assign({ platform: 'local' }, globalCfg, user, project, local, vars, flags).platform
  const adapter = load(dir, platform)
  if (adapter.platform && adapter.platform !== platform) throw Error('Conflicting adapter')

  const adapterDefaults = platform === 'antigravity'
    ? { scope: 'workspace', profile: 'core' }
    : { scope: 'workspace', profile: 'core' }

  const defaults = {
    platform,
    profile: 'core',
    scope: 'workspace',
    privacyBlock: true,
    schemaVersion: 1,
    paths: { docs: 'docs', plans: 'plans' },
    enabled: [],
    disabled: [],
    hooks: { enabled: true },
    telemetry: { enabled: false, retentionDays: 14 },
    trustedKeys: []
  }

  const layers = {
    defaults,
    adapterDefaults,
    global: globalCfg,
    user,
    project,
    adapter,
    local,
    vars,
    flags
  }

  const value = {}
  const sources = {}
  for (const [source, input] of Object.entries(layers)) {
    for (const [key, val] of Object.entries(input)) {
      if (key === '$schema') continue
      if (key === 'paths' || key === 'hooks' || key === 'telemetry') {
        value[key] = { ...(value[key] || {}), ...val }
      } else {
        value[key] = val
      }
      sources[key] = source
    }
  }

  if (value.enabled.some((x) => value.disabled.includes(x))) throw Error('Conflicting skills')
  return { value, sources }
}

export { validate }
