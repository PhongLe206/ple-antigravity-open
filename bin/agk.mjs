#!/usr/bin/env node
import manifest from '../manifest.json' with { type: 'json' }
import { parseArgs } from 'node:util'
import path from 'node:path'
import fs from 'node:fs'
import http from 'node:http'
import { spawnSync } from 'node:child_process'
import { parse } from 'yaml'
import { dashboard, record, clearMetrics, exportSafeMetrics } from '../core/metrics.mjs'
import { target } from '../core/paths.mjs'
import { config, redactConfigValue, validate as validateConfig } from '../core/config.mjs'
import { lifecycle, inspectHooksManifest } from '../core/lifecycle.mjs'
import { AgkError } from '../core/errors.mjs'
import { buildRegistry, loadRegistryState, saveRegistryState } from '../core/registry.mjs'
import { createPlan, planStatus, updatePhaseStatus, addPhase } from '../core/plans.mjs'
import { skills as catalogSkills } from '../adapters/antigravity/render.mjs'

const start = performance.now()
let metricEvent = null

const catalogDir = path.resolve(import.meta.dirname, '../catalog')

const HELP_TEXT = `Ple Antigravity Open CLI v${manifest.version} (agk)

Usage:
  agk <command> [subcommand] [options]

Lifecycle Commands:
  agk init [--workspace PATH] [--profile CORE|FULL|...] [--platform antigravity|local] [--apply]
  agk install --workspace PATH [--profile ...] [--platform ...] [--scope workspace|user] [--from ZIP] [--sha256 HEX] [--signature SIG] [--trusted-key PEM]... [--apply]
  agk update --workspace PATH [options] [--apply]
  agk rollback --workspace PATH --transaction UUID [--apply]
  agk uninstall --workspace PATH [--apply]
  agk repair --workspace PATH [--apply]
  agk verify [--workspace PATH] [--full]
  agk doctor [--workspace PATH]
  agk status [--workspace PATH]

Configuration & Registry Commands:
  agk config show [--workspace PATH]
  agk config validate [--workspace PATH]
  agk config explain [--workspace PATH]
  agk skills list [--workspace PATH]
  agk skills info <skill-id> [--workspace PATH]
  agk skills validate [<skill-id>] [--workspace PATH]
  agk skills enable <skill-id> [--workspace PATH] [--dry-run]
  agk skills disable <skill-id> [--workspace PATH] [--dry-run]
  agk skills update [--workspace PATH] [--apply]
  agk agents list
  agk agents validate
  agk hooks list
  agk hooks validate
  agk hooks test [--event NAME] [--input JSON] [--workspace PATH]

Plan & Dashboard Commands:
  agk plan create --title TEXT [--phases a,b,c] [--dir PATH] [--priority P1|P2|P3] [--global]
  agk plan status [--dir PATH] [--workspace PATH]
  agk plan check <phase-id> [--dir PATH] [--workspace PATH]
  agk plan uncheck <phase-id> [--dir PATH] [--workspace PATH]
  agk plan add-phase --title TEXT [--dir PATH] [--priority P1|P2|P3] [--workspace PATH]
  agk dashboard [--export FILE.html] [--serve] [--port 3456] [--host 127.0.0.1] [--clear-metrics] [--export-metrics FILE.json]

Global Options:
  -v, --version   Show Ple Antigravity Open version
  -h, --help      Show this help message
      --json      Output structured JSON (default for non-help commands)
      --dry-run   Preview changes without mutating disk
      --apply     Apply changes to workspace/runtime`

function safeReadJson(filePath, fallback = null) {
  if (!fs.existsSync(filePath)) return fallback
  return JSON.parse(fs.readFileSync(filePath, 'utf8'))
}

function writeJsonAtomic(filePath, obj) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const tmp = `${filePath}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8')
  fs.renameSync(tmp, filePath)
}

function listAgents() {
  const agentsDir = path.join(catalogDir, 'agents')
  const files = fs.readdirSync(agentsDir).filter((f) => f.endsWith('.md')).sort()
  const items = []
  const errors = []

  for (const file of files) {
    const slug = path.basename(file, '.md')
    const raw = fs.readFileSync(path.join(agentsDir, file), 'utf8')
    const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)
    let attrs = {}
    const itemErrors = []
    if (!fm) {
      itemErrors.push('Missing YAML frontmatter')
    } else {
      try {
        attrs = parse(fm[1]) || {}
      } catch (e) {
        itemErrors.push('Invalid YAML: ' + e.message)
      }
    }
    if (attrs.name !== slug) itemErrors.push(`Name mismatch: ${attrs.name} != ${slug}`)
    if (attrs.subagent !== true) itemErrors.push('Missing subagent: true')
    if (attrs.model && !['inherit', 'flash_lite', 'flash', 'pro'].includes(attrs.model)) {
      itemErrors.push(`Invalid model: ${attrs.model}`)
    }
    if (!attrs.description) itemErrors.push('Missing description')
    if (Buffer.byteLength(raw) > 23500) itemErrors.push('Exceeds 23,500 bytes')

    if (itemErrors.length) errors.push({ agent: slug, errors: itemErrors })
    items.push({
      id: slug,
      model: attrs.model || 'inherit',
      subagent: Boolean(attrs.subagent),
      description: String(attrs.description || ''),
      valid: itemErrors.length === 0
    })
  }
  return { ok: errors.length === 0, count: items.length, agents: items, errors }
}

function inspectHooks() {
  const res = inspectHooksManifest(catalogDir, { checkSyntax: true })
  if (res.errors.includes('Missing hooks.json')) {
    throw new AgkError('Missing catalog/hooks.json', 2, 'HOOKS_MISSING')
  }
  return res
}

function testHook(eventName = 'PreToolUse', inputJson, dir) {
  const info = inspectHooks()
  const targetEntry = info.hooks.find((h) => h.event === eventName)
  if (!targetEntry || !targetEntry.script) {
    throw new AgkError(`No executable hook handler found for event: ${eventName}`, 2, 'HOOK_NOT_FOUND')
  }
  const scriptPath = path.resolve(catalogDir, targetEntry.script)
  let payloadObj
  if (inputJson) {
    try {
      payloadObj = JSON.parse(inputJson)
    } catch (e) {
      throw new AgkError('Invalid --input JSON: ' + e.message, 2, 'INVALID_INPUT')
    }
  } else {
    payloadObj = eventName === 'PreToolUse'
      ? { cwd: dir, toolName: 'Read', toolCall: { args: { AbsolutePath: '.env' } } }
      : { cwd: dir, prompt: 'test event payload', sessionId: 'agk-hook-test' }
  }

  const run = spawnSync(process.execPath, [scriptPath], {
    cwd: dir,
    input: JSON.stringify(payloadObj),
    encoding: 'utf8',
    timeout: 5000,
    windowsHide: true,
    env: { ...process.env, AGK_PLUGIN_ROOT: catalogDir, AGK_WORKSPACE: dir }
  })

  let parsedOutput = null
  try {
    parsedOutput = run.stdout.trim() ? JSON.parse(run.stdout.trim()) : {}
  } catch {
    parsedOutput = { rawStdout: run.stdout.trim() }
  }
  return {
    ok: run.status === 0 || run.status === 2,
    event: eventName,
    script: targetEntry.script,
    status: run.status,
    decision: parsedOutput?.decision || (run.status === 2 ? 'deny' : 'allow'),
    parsedOutput
  }
}

function mutateSkillToggle(dir, id, enableFlag, dryRun) {
  if (!id || !catalogSkills.includes(id)) {
    throw new AgkError(`Unknown skill: ${id || '<missing>'}`, 2, 'UNKNOWN_SKILL')
  }
  const cfgPath = target(dir, '.agk/config.json')
  const existingCfg = safeReadJson(cfgPath, null)
  const regState = loadRegistryState(dir)

  const nextDisabled = new Set(regState.disabled || [])
  const nextEnabled = new Set(regState.enabled || [])
  if (enableFlag) {
    nextDisabled.delete(id)
    nextEnabled.add(id)
  } else {
    nextEnabled.delete(id)
    nextDisabled.add(id)
  }

  let nextCfg = existingCfg ? structuredClone(existingCfg) : null
  if (nextCfg) {
    const cfgDis = new Set(nextCfg.disabled || [])
    const cfgEn = new Set(nextCfg.enabled || [])
    if (enableFlag) {
      cfgDis.delete(id)
      cfgEn.add(id)
    } else {
      cfgEn.delete(id)
      cfgDis.add(id)
    }
    nextCfg.disabled = [...cfgDis].sort()
    nextCfg.enabled = [...cfgEn].sort()
    validateConfig(nextCfg)
  }

  if (!dryRun) {
    regState.disabled = [...nextDisabled].sort()
    regState.enabled = [...nextEnabled].sort()
    saveRegistryState(dir, regState)
    if (nextCfg) writeJsonAtomic(cfgPath, nextCfg)
  }

  return {
    ok: true,
    applied: !dryRun,
    skill: id,
    state: enableFlag ? 'enabled' : 'disabled',
    registryUpdated: !dryRun,
    configUpdated: Boolean(!dryRun && nextCfg)
  }
}

async function serveDashboardFallback(dir, host, port) {
  const allowedHosts = new Set(['127.0.0.1', 'localhost', '::1'])
  if (!allowedHosts.has(host)) {
    throw new AgkError(`Refusing to bind non-loopback host: ${host}`, 2, 'UNSAFE_HOST')
  }
  const serverModulePath = path.resolve(import.meta.dirname, '../dashboard/server.mjs')
  if (fs.existsSync(serverModulePath)) {
    const mod = await import('../dashboard/server.mjs')
    return mod.startDashboardServer({ workspace: dir, host, port })
  }

  const server = http.createServer((req, res) => {
    if (req.method !== 'GET') {
      res.writeHead(405, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'Read-only dashboard' }))
      return
    }
    const urlPath = (req.url || '/').split('?')[0]
    if (urlPath === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ ok: true, service: 'plans-dashboard', product: manifest.displayName, version: manifest.version }))
      return
    }
    if (urlPath === '/api/plans') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(planStatus({ workspace: dir })))
      return
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end(dashboard(dir))
  })

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host, resolve)
  })
  return { server, host, port: server.address().port }
}

const str = { type: 'string' }
const flag = { type: 'boolean' }

try {
  const { values: v, positionals: [cmd, sub, arg3, ...extra] } = parseArgs({
    allowPositionals: true,
    options: {
      workspace: str,
      profile: str,
      platform: str,
      scope: str,
      transaction: str,
      from: str,
      sha256: str,
      signature: str,
      home: str,
      export: str,
      port: str,
      host: str,
      event: str,
      input: str,
      title: str,
      phases: str,
      dir: str,
      priority: str,
      reason: str,
      'export-metrics': str,
      'trusted-key': { ...str, multiple: true },
      disable: { ...str, multiple: true },
      enable: { ...str, multiple: true },
      apply: flag,
      'dry-run': flag,
      full: flag,
      force: flag,
      json: flag,
      serve: flag,
      global: flag,
      'clear-metrics': flag,
      offline: flag,
      version: { ...flag, short: 'v' },
      help: { ...flag, short: 'h' }
    }
  })

  if (v.version) {
    console.log(v.json ? JSON.stringify({ name: manifest.name, version: manifest.version }) : manifest.version)
  } else if (v.help || !cmd) {
    console.log(HELP_TEXT)
    if (!cmd && !v.help) process.exitCode = 2
  } else {
    if (v.apply && v['dry-run']) throw new AgkError('Cannot combine --apply and --dry-run', 2, 'INVALID_ARGS')

    const dir = path.resolve(v.workspace || process.cwd())
    const flags = {}
    for (const k of ['profile', 'platform', 'scope']) if (v[k]) flags[k] = v[k]
    if (v.enable) flags.enabled = v.enable
    if (v.disable) flags.disabled = v.disable

    let result
    if (cmd === 'dashboard') {
      metricEvent = { dir, cmd: 'dashboard' }
      if (v['clear-metrics']) {
        const res = clearMetrics(dir)
        result = { ok: true, clearedFiles: res.removed }
      } else if (v['export-metrics']) {
        const outPath = target(dir, v['export-metrics'])
        const exported = exportSafeMetrics(dir)
        writeJsonAtomic(outPath, exported)
        result = { ok: true, exported: exported.totalEvents, file: path.relative(dir, outPath).replaceAll('\\', '/') }
      } else if (v.serve) {
        const host = v.host || '127.0.0.1'
        const port = v.port ? Number.parseInt(v.port, 10) : 3456
        const running = await serveDashboardFallback(dir, host, port)
        console.log(JSON.stringify({ ok: true, serving: true, url: `http://${running.host}:${running.port}`, plansUrl: `http://${running.host}:${running.port}/plans` }))
        // Keep process alive while HTTP server listens
        await new Promise((resolve) => running.server.once('close', resolve))
        result = null
      } else {
        const out = target(dir, v.export || 'agk-dashboard.html')
        if (!out.endsWith('.html')) throw new AgkError('Expected .html output file', 2, 'INVALID_EXTENSION')
        fs.mkdirSync(path.dirname(out), { recursive: true })
        fs.writeFileSync(out, dashboard(dir), 'utf8')
        result = { ok: true, file: path.relative(dir, out).replaceAll('\\', '/') }
      }
    } else if (cmd === 'config') {
      metricEvent = { dir, cmd: 'config' }
      const loaded = config(dir, flags, process.env, v.home || undefined)
      if (sub === 'explain') {
        result = { value: redactConfigValue(loaded.value), sources: loaded.sources }
      } else if (sub === 'show') {
        result = { ok: true, config: redactConfigValue(loaded.value) }
      } else if (sub === 'validate') {
        validateConfig(loaded.value)
        result = { ok: true, valid: true, config: redactConfigValue(loaded.value) }
      } else {
        throw new AgkError(`Unknown config subcommand: ${sub || '<none>'}`, 2, 'INVALID_SUBCOMMAND')
      }
    } else if (cmd === 'skills') {
      metricEvent = { dir, cmd: 'skills' }
      const cfg = config(dir, flags, process.env, v.home || undefined).value
      if (sub === 'list') {
        const reg = buildRegistry(dir, { profile: cfg.profile })
        result = {
          ok: true,
          total: reg.total,
          healthy: reg.healthy,
          quarantined: reg.quarantined,
          skills: reg.skills.map((s) => ({
            id: s.id,
            version: s.version,
            category: s.category,
            enabled: s.enabled,
            health: s.health,
            tokenBudget: s.tokenBudget,
            description: s.description
          }))
        }
      } else if (sub === 'info') {
        if (!arg3) throw new AgkError('Specify skill ID: agk skills info <id>', 2, 'MISSING_ARG')
        const reg = buildRegistry(dir, { profile: cfg.profile })
        const found = reg.skills.find((s) => s.id === arg3)
        if (!found) throw new AgkError(`Unknown skill: ${arg3}`, 2, 'UNKNOWN_SKILL')
        result = { ok: true, skill: found }
      } else if (sub === 'validate') {
        const reg = buildRegistry(dir, { profile: cfg.profile })
        if (arg3) {
          const found = reg.skills.find((s) => s.id === arg3)
          if (!found) throw new AgkError(`Unknown skill: ${arg3}`, 2, 'UNKNOWN_SKILL')
          result = { ok: found.health !== 'error', skill: found }
        } else {
          const errors = reg.skills.filter((s) => s.errors.length > 0).map((s) => ({ id: s.id, errors: s.errors }))
          result = { ok: errors.length === 0, total: reg.total, healthy: reg.healthy, quarantined: reg.quarantined, errored: reg.errored, errors }
        }
        if (!result.ok) process.exitCode = 5
      } else if (sub === 'enable') {
        result = mutateSkillToggle(dir, arg3, true, Boolean(v['dry-run']))
      } else if (sub === 'disable') {
        result = mutateSkillToggle(dir, arg3, false, Boolean(v['dry-run']))
      } else if (sub === 'update') {
        const reg = buildRegistry(dir, { profile: cfg.profile })
        if (!v['dry-run']) {
          const state = loadRegistryState(dir)
          state.lastSyncedAt = new Date().toISOString()
          state.skillChecksums = Object.fromEntries(reg.skills.map((s) => [s.id, s.checksum]))
          saveRegistryState(dir, state)
        }
        const installedMeta = safeReadJson(target(dir, '.agk/installed.json'), null)
        let lifecycleResult = null
        if (installedMeta && v.apply) {
          lifecycleResult = lifecycle('update', dir, flags, true, null, { force: v.force, scope: v.scope, home: v.home })
        }
        result = { ok: reg.errored === 0, updated: reg.total, healthy: reg.healthy, lifecycleUpdated: Boolean(lifecycleResult?.applied) }
      } else {
        throw new AgkError(`Unknown skills subcommand: ${sub || '<none>'}`, 2, 'INVALID_SUBCOMMAND')
      }
    } else if (cmd === 'agents') {
      metricEvent = { dir, cmd: 'agents' }
      if (sub === 'list') {
        const res = listAgents()
        result = { ok: true, count: res.count, agents: res.agents }
      } else if (sub === 'validate') {
        result = listAgents()
        if (!result.ok) process.exitCode = 5
      } else {
        throw new AgkError(`Unknown agents subcommand: ${sub || '<none>'}`, 2, 'INVALID_SUBCOMMAND')
      }
    } else if (cmd === 'hooks') {
      metricEvent = { dir, cmd: 'hooks' }
      if (sub === 'list') {
        const info = inspectHooks()
        result = { ok: true, events: info.events, hooks: info.hooks }
      } else if (sub === 'validate') {
        result = inspectHooks()
        if (!result.ok) process.exitCode = 5
      } else if (sub === 'test') {
        result = testHook(v.event || 'PreToolUse', v.input, dir)
      } else {
        throw new AgkError(`Unknown hooks subcommand: ${sub || '<none>'}`, 2, 'INVALID_SUBCOMMAND')
      }
    } else if (cmd === 'plan') {
      metricEvent = { dir, cmd: 'plan' }
      if (sub === 'create') {
        result = createPlan({
          workspace: dir,
          title: v.title || arg3,
          phases: v.phases ? v.phases.split(',') : undefined,
          dir: v.dir,
          priority: v.priority || 'P2',
          isGlobal: Boolean(v.global)
        })
      } else if (sub === 'status') {
        result = planStatus({ workspace: dir, planPath: v.dir || arg3 })
      } else if (sub === 'check') {
        if (!arg3) throw new AgkError('Specify phase ID: agk plan check <phase-id>', 2, 'MISSING_ARG')
        result = updatePhaseStatus({ workspace: dir, dir: v.dir, phaseId: arg3, status: 'completed' })
      } else if (sub === 'uncheck') {
        if (!arg3) throw new AgkError('Specify phase ID: agk plan uncheck <phase-id>', 2, 'MISSING_ARG')
        result = updatePhaseStatus({ workspace: dir, dir: v.dir, phaseId: arg3, status: 'pending' })
      } else if (sub === 'add-phase') {
        result = addPhase({ workspace: dir, dir: v.dir, title: v.title || arg3, priority: v.priority || 'P2' })
      } else {
        throw new AgkError(`Unknown plan subcommand: ${sub || '<none>'}`, 2, 'INVALID_SUBCOMMAND')
      }
    } else {
      const requireWorkspace = ['install', 'update', 'rollback', 'uninstall', 'repair']
      if (sub || extra.length || (requireWorkspace.includes(cmd) && !v.workspace)) {
        throw new AgkError('Specify --workspace <path>', 2, 'MISSING_WORKSPACE')
      }
      if (v.apply || ['verify', 'doctor', 'status', 'init', 'uninstall', 'repair'].includes(cmd)) {
        metricEvent = { dir, cmd }
      }
      result = lifecycle(cmd, dir, flags, Boolean(v.apply), v.transaction, {
        scope: v.scope,
        from: v.from,
        sha256: v.sha256,
        signature: v.signature,
        trustedKeys: v['trusted-key'],
        full: Boolean(v.full),
        force: Boolean(v.force),
        home: v.home
      })
      if (result.ok === false) {
        process.exitCode = result.recommendedExitCode || 5
      }
    }

    if (result !== null) console.log(JSON.stringify(result))
  }
} catch (e) {
  const code = e instanceof AgkError ? e.exitCode : 2
  const payload = { error: e.message }
  if (e instanceof AgkError) {
    payload.code = e.code
    if (e.details) payload.details = e.details
  }
  console.error(JSON.stringify(payload))
  process.exitCode = code
} finally {
  if (metricEvent) {
    try {
      record(metricEvent.dir, metricEvent.cmd, !process.exitCode || process.exitCode === 0, performance.now() - start)
    } catch {}
  }
}
