import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

export function resolveAgyBinary() {
  if (process.platform === 'win32') {
    const local = path.join(process.env.LOCALAPPDATA || '', 'agy', 'bin', 'agy.exe')
    if (local && fs.existsSync(local)) return local
    return 'agy.exe'
  }
  return 'agy'
}

export function detectAgyVersion() {
  const bin = resolveAgyBinary()
  const res = spawnSync(bin, ['--version'], { encoding: 'utf8', timeout: 3000 })
  if (res.status !== 0) return null
  return String(res.stdout || '').trim() || null
}

export function supportMatrix() {
  return {
    antigravityCli: {
      verifiedVersion: detectAgyVersion() || '1.5.21',
      events: ['SessionStart', 'PreToolUse', 'PostToolUse', 'PreInvocation', 'PostInvocation', 'Stop'],
      supportsPluginValidate: true,
      supportsStrictValidation: true,
      discoveryPaths: ['.agents/plugins/', '~/.gemini/config/plugins/']
    },
    antigravityApp: {
      status: 'shared-contract-via-plugin-spec',
      notes: 'Uses identical plugin.json, hooks.json, skills/, agents/, rules/ format validated by agy plugin validate; interactive UI login required for live sessions.'
    },
    antigravityIde: {
      status: 'shared-contract-via-plugin-spec',
      notes: 'Shares workspace .agents/ discovery and plugin validation schema; artifactDirectoryPath uses antigravity-ide/.'
    },
    localCli: {
      status: 'verified',
      notes: 'Runs agk CLI, lifecycle, config explain, plans, skill registry, offline evals, and dashboard without AI login.'
    }
  }
}
