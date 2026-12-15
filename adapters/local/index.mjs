import fs from 'node:fs'
import path from 'node:path'

export function localCapabilities() {
  return {
    platform: 'local',
    requiresAuth: false,
    supportsSkills: true,
    supportsHooksSimulation: true,
    supportsPlansCli: true,
    supportsDashboard: true,
    supportsLiveModelExecution: false
  }
}

export function inspectLocalWorkspace(workspaceRoot) {
  const dir = path.resolve(workspaceRoot)
  return {
    workspaceRoot: dir,
    hasAgkConfig: fs.existsSync(path.join(dir, '.agk', 'config.json')),
    hasPluginInstall: fs.existsSync(path.join(dir, '.agk', 'installed.json')),
    hasPlansDir: fs.existsSync(path.join(dir, 'plans')),
    capabilities: localCapabilities()
  }
}
