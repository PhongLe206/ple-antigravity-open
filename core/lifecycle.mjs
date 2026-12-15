import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { createHash, randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { parse } from 'yaml'
import { render, skills as allCatalogSkills } from '../adapters/antigravity/render.mjs'
import { target } from './paths.mjs'
import { scope } from './scope.mjs'
import { config, redactConfigValue, validate as validateConfig } from './config.mjs'
import { AgkError } from './errors.mjs'
import { threeWayMerge } from './merge.mjs'
import { verifyChecksum, verifyBundleSignature } from './signing.mjs'
import { extractZip } from './zip.mjs'
import manifest from '../manifest.json' with { type: 'json' }
import runtimeLock from '../runtime-lock.json' with { type: 'json' }

const digest = (b) => createHash('sha256').update(b).digest('hex')

function snapshot(dir) {
  const files = {}
  if (fs.existsSync(dir)) {
    for (const name of fs.readdirSync(dir, { recursive: true }).sort()) {
      const f = name.replaceAll('\\', '/')
      const p = target(dir, f)
      if (fs.statSync(p).isFile()) files[f] = digest(fs.readFileSync(p))
    }
  }
  return digest(JSON.stringify(files))
}

function collectFileHashes(dir) {
  const files = {}
  if (fs.existsSync(dir)) {
    for (const name of fs.readdirSync(dir, { recursive: true }).sort()) {
      const f = name.replaceAll('\\', '/')
      const p = target(dir, f)
      if (fs.statSync(p).isFile()) files[f] = digest(fs.readFileSync(p))
    }
  }
  return files
}

function parseVersion(v) {
  const clean = String(v || '0.0.0').trim().replace(/^v/i, '')
  const [core, pre] = clean.split('-', 2)
  const parts = core.split('.').map((n) => Number.parseInt(n, 10) || 0)
  while (parts.length < 3) parts.push(0)
  return { parts: parts.slice(0, 3), pre: pre || null }
}

export function compareVersions(a, b) {
  const va = parseVersion(a)
  const vb = parseVersion(b)
  for (let i = 0; i < 3; i++) {
    if (va.parts[i] !== vb.parts[i]) return va.parts[i] > vb.parts[i] ? 1 : -1
  }
  if (!va.pre && vb.pre) return 1
  if (va.pre && !vb.pre) return -1
  if (va.pre && vb.pre && va.pre !== vb.pre) return va.pre > vb.pre ? 1 : -1
  return 0
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

function mapFsError(err) {
  if (err instanceof AgkError) return err
  if (err?.code === 'ENOSPC') return new AgkError('Insufficient disk space: ' + err.message, 7, 'DISK_FULL')
  if (err?.code === 'EACCES' || err?.code === 'EROFS' || err?.code === 'EPERM') {
    return new AgkError('Permission denied or read-only filesystem: ' + err.message, 7, 'PERMISSION_DENIED')
  }
  if (err?.code === 'EBUSY') {
    return new AgkError('File locked by another process: ' + err.message, 7, 'FILE_LOCKED')
  }
  return err
}

function withRetry(fn, opts = {}) {
  const retries = opts.retries ?? 4
  const baseMs = opts.retryDelayMs ?? 20
  let lastErr
  for (let i = 0; i <= retries; i++) {
    try {
      return fn()
    } catch (e) {
      lastErr = e
      const retryable = e?.code === 'EBUSY' || e?.code === 'EPERM' || e?.code === 'ENOTEMPTY'
      if (!retryable || i === retries) break
      sleepSync(baseMs * Math.pow(2, i))
    }
  }
  throw mapFsError(lastErr)
}

function writeJsonAtomic(filePath, obj) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const tmp = `${filePath}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8')
  fs.renameSync(tmp, filePath)
}

function readJsonSafe(filePath, fallback = null) {
  if (!filePath || !fs.existsSync(filePath)) return fallback
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''))
  } catch {
    return fallback
  }
}

function existingAncestor(dirPath) {
  let cur = path.resolve(dirPath)
  while (!fs.existsSync(cur)) {
    const parent = path.dirname(cur)
    if (parent === cur) break
    cur = parent
  }
  return cur
}

function probeDiskSpace(dirPath, minBytes = 5 * 1024 * 1024) {
  const anchor = existingAncestor(dirPath)
  if (typeof fs.statfsSync === 'function') {
    const stats = fs.statfsSync(anchor)
    const freeBytes = Number(stats.bavail) * Number(stats.bsize)
    if (Number.isFinite(freeBytes) && freeBytes < minBytes) {
      throw new AgkError(`Insufficient disk space (${freeBytes} bytes free, need ${minBytes} bytes)`, 7, 'DISK_FULL')
    }
    return freeBytes
  }
  return null
}

function probeWritePermission(dirPath, simulateReadOnly = false) {
  if (simulateReadOnly) {
    throw new AgkError(`Target directory is read-only: ${dirPath}`, 7, 'PERMISSION_DENIED')
  }
  const anchor = existingAncestor(dirPath)
  const probeFile = path.join(anchor, `.agk-probe-${process.pid}-${Date.now()}`)
  try {
    fs.writeFileSync(probeFile, 'ok', { flag: 'wx' })
    fs.unlinkSync(probeFile)
    return true
  } catch (e) {
    throw mapFsError(e)
  }
}

function runProbe(bin, args = ['--version']) {
  const r = spawnSync(bin, args, { encoding: 'utf8', timeout: 4000, windowsHide: true })
  if (r.error || r.status !== 0) {
    return { found: false, bin, version: null, error: r.error?.message || String(r.stderr || '').trim() || `exit ${r.status}` }
  }
  const out = `${r.stdout || ''}\n${r.stderr || ''}`.trim()
  return { found: Boolean(out), bin, version: out.split(/\r?\n/)[0].trim() }
}

function detectEnvironment(dir, cfgResult, opts = {}) {
  const custom = opts.probes || null
  const checks = {}
  const missingCritical = []

  const nodeVersion = custom?.node ?? process.version
  const nodeMajor = Number.parseInt(String(nodeVersion).replace(/^v/, '').split('.')[0], 10) || 0
  checks.node = {
    ok: nodeMajor >= 20,
    version: String(nodeVersion),
    lockedVersion: runtimeLock.node
  }
  if (!checks.node.ok) missingCritical.push(`Node.js >= 20 required (found ${nodeVersion})`)

  if (custom && Object.hasOwn(custom, 'git')) {
    checks.git = custom.git ? { ok: true, version: String(custom.git) } : { ok: false, version: null }
  } else {
    const g = runProbe('git', ['--version'])
    checks.git = { ok: g.found, version: g.version, error: g.error }
  }
  if (!checks.git.ok) missingCritical.push('git CLI not found')

  if (custom && Object.hasOwn(custom, 'npm')) {
    checks.npm = custom.npm ? { ok: true, version: String(custom.npm) } : { ok: false, version: null }
  } else {
    const npmCliCandidates = [
      path.resolve(path.dirname(process.execPath), '../../npm/bin/npm-cli.js'),
      path.resolve(path.dirname(process.execPath), '../lib/node_modules/npm/bin/npm-cli.js'),
      path.join(path.dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js')
    ]
    const bundledCli = npmCliCandidates.find((p) => fs.existsSync(p))
    const n = bundledCli
      ? runProbe(process.execPath, [bundledCli, '--version'])
      : (process.platform === 'win32'
          ? runProbe('cmd.exe', ['/d', '/c', 'npm', '--version'])
          : runProbe('npm', ['--version']))
    checks.npm = { ok: n.found, version: n.version, lockedVersion: runtimeLock.npm }
  }

  if (custom && Object.hasOwn(custom, 'python')) {
    checks.python = custom.python ? { ok: true, version: String(custom.python) } : { ok: false, version: null }
  } else {
    const candidates = process.platform === 'win32'
      ? [path.join(dir, '.venv/Scripts/python.exe'), 'python', 'py']
      : [path.join(dir, '.venv/bin/python'), 'python3', 'python']
    let pyRes = { ok: false, version: null, windowsAppsAlias: false }
    for (const c of candidates) {
      if (c.includes(path.sep) && !fs.existsSync(c)) continue
      const p = c === 'py' ? runProbe('py', ['-3', '--version']) : runProbe(c, ['--version'])
      if (p.found && /Python \d+\.\d+/i.test(p.version || '')) {
        pyRes = { ok: true, bin: c, version: p.version, lockedVersion: runtimeLock.python, windowsAppsAlias: false }
        break
      }
      if (c === 'python' && process.platform === 'win32' && /Microsoft Store|was not found/i.test(p.error || '')) {
        pyRes.windowsAppsAlias = true
      }
    }
    checks.python = pyRes
  }

  if (custom && Object.hasOwn(custom, 'pip')) {
    checks.pip = custom.pip ? { ok: true, version: String(custom.pip) } : { ok: false, version: null }
  } else if (checks.python.ok && checks.python.bin) {
    const pArgs = checks.python.bin === 'py' ? ['-3', '-m', 'pip', '--version'] : ['-m', 'pip', '--version']
    const pip = runProbe(checks.python.bin, pArgs)
    checks.pip = { ok: pip.found, version: pip.version, lockedVersion: runtimeLock.pip }
  } else {
    checks.pip = { ok: false, version: null }
  }

  if (custom && Object.hasOwn(custom, 'agy')) {
    checks.antigravityCli = custom.agy ? { ok: true, version: String(custom.agy) } : { ok: false, version: null }
  } else {
    const agyBin = process.platform === 'win32'
      ? path.join(process.env.LOCALAPPDATA || '', 'agy', 'bin', 'agy.exe')
      : 'agy'
    const a = (!agyBin.includes(path.sep) || fs.existsSync(agyBin)) ? runProbe(agyBin, ['--version']) : { found: false }
    checks.antigravityCli = { ok: a.found, bin: a.found ? agyBin : null, version: a.version }
  }

  let diskFreeBytes = null
  let diskOk = true
  try {
    diskFreeBytes = probeDiskSpace(dir, opts.minDiskBytes ?? 5 * 1024 * 1024)
  } catch (e) {
    diskOk = false
    missingCritical.push(e.message)
  }

  let writable = true
  try {
    probeWritePermission(dir, opts.simulateReadOnly)
  } catch (e) {
    writable = false
    missingCritical.push(e.message)
  }

  return {
    os: process.platform,
    arch: process.arch,
    pathConfigured: Boolean(process.env.PATH && process.env.PATH.length > 0),
    diskFreeBytes,
    diskOk,
    writable,
    checks,
    missingCritical
  }
}

export function inspectHooksManifest(pluginDir, { checkSyntax = false } = {}) {
  const hooksJsonPath = path.join(pluginDir, 'hooks.json')
  if (!fs.existsSync(hooksJsonPath)) {
    return { ok: false, events: [], hooks: [], errors: ['Missing hooks.json'] }
  }
  const validEvents = new Set(['SessionStart', 'PreToolUse', 'PostToolUse', 'PreInvocation', 'PostInvocation', 'Stop'])
  const errors = []
  const hooks = []
  const events = new Set()

  let parsed
  try {
    parsed = JSON.parse(fs.readFileSync(hooksJsonPath, 'utf8'))
  } catch (e) {
    return { ok: false, events: [], hooks: [], errors: ['Invalid hooks.json: ' + e.message] }
  }

  const rootObj = parsed.hooks && typeof parsed.hooks === 'object' ? { default: parsed.hooks } : parsed
  for (const [groupName, eventMap] of Object.entries(rootObj || {})) {
    if (!eventMap || typeof eventMap !== 'object') continue
    for (const [ev, blocks] of Object.entries(eventMap)) {
      if (!validEvents.has(ev)) {
        errors.push(`Unsupported hook event in ${groupName}: ${ev}`)
        continue
      }
      events.add(ev)
      for (const item of Array.isArray(blocks) ? blocks : []) {
        const subHooks = Array.isArray(item.hooks) ? item.hooks : (item.command ? [item] : [])
        for (const h of subHooks) {
          const cmd = String(h.command || '')
          const match = cmd.match(/(?:\$\{PLUGIN_ROOT\}\/|\.\/)([^\s"']+\.(?:cjs|mjs|js))/)
          const rel = match ? match[1] : null
          const abs = rel ? target(pluginDir, rel) : null
          const exists = Boolean(abs && fs.existsSync(abs))
          if (rel && !exists) errors.push(`Missing hook handler for ${ev} (${groupName}): ${rel}`)
          if (checkSyntax && exists) {
            const syn = spawnSync(process.execPath, ['--check', abs], { encoding: 'utf8', windowsHide: true })
            if (syn.status !== 0) errors.push(`Syntax error in ${rel}: ${syn.stderr}`)
          }
          hooks.push({ group: groupName, event: ev, matcher: item.matcher || '*', command: cmd, script: rel, exists })
        }
      }
    }
  }
  return { ok: errors.length === 0, events: [...events], hooks, errors }
}

function verifyRenderedPluginDeep(pluginDir, old) {
  const errors = []
  let checkedFiles = 0

  const pluginJsonPath = path.join(pluginDir, 'plugin.json')
  if (!fs.existsSync(pluginJsonPath)) {
    errors.push('Missing plugin.json')
  } else {
    try {
      const pj = JSON.parse(fs.readFileSync(pluginJsonPath, 'utf8'))
      if ('repository' in pj || 'repositories' in pj || 'repo_url' in pj) {
        errors.push('Forbidden repository metadata found in plugin.json')
      }
      checkedFiles++
    } catch (e) {
      errors.push('Invalid plugin.json: ' + e.message)
    }
  }

  const hooksRes = inspectHooksManifest(pluginDir)
  checkedFiles++
  if (!hooksRes.ok) errors.push(...hooksRes.errors)

  const skillsDir = path.join(pluginDir, 'skills')
  if (fs.existsSync(skillsDir)) {
    for (const id of fs.readdirSync(skillsDir).filter((x) => x.startsWith('agk-'))) {
      const sm = path.join(skillsDir, id, 'SKILL.md')
      if (!fs.existsSync(sm)) {
        errors.push(`Missing SKILL.md for ${id}`)
        continue
      }
      checkedFiles++
      const raw = fs.readFileSync(sm, 'utf8')
      const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)
      if (!fm) {
        errors.push(`Missing YAML frontmatter in skills/${id}/SKILL.md`)
      } else {
        try {
          const parsed = parse(fm[1]) || {}
          if (parsed.name !== id) errors.push(`Skill name mismatch in skills/${id}/SKILL.md`)
        } catch (e) {
          errors.push(`Invalid YAML in skills/${id}/SKILL.md: ${e.message}`)
        }
      }
    }
  }

  if (old?.fileHashes && typeof old.fileHashes === 'object') {
    const currentHashes = collectFileHashes(pluginDir)
    for (const [f, h] of Object.entries(old.fileHashes)) {
      if (currentHashes[f] !== h) errors.push(`File hash mismatch: ${f}`)
    }
    for (const f of Object.keys(currentHashes)) {
      if (!Object.hasOwn(old.fileHashes, f)) errors.push(`Unmanaged extra file: ${f}`)
    }
  }

  return { valid: errors.length === 0, checkedFiles, errors }
}

function listBackups(backupsDir) {
  if (!fs.existsSync(backupsDir)) return []
  return fs.readdirSync(backupsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => {
      const full = path.join(backupsDir, d.name)
      const prev = readJsonSafe(path.join(full, 'previous.json'), null)
      const stat = fs.statSync(full)
      return { id: d.name, path: full, hasPlugin: fs.existsSync(path.join(full, 'plugin')), previous: prev, mtimeMs: stat.mtimeMs }
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
}

function pruneBackups(backupsDir, keep = 2, keepId = null) {
  const backups = listBackups(backupsDir)
  let kept = 0
  for (const item of backups) {
    if (item.id === keepId || kept < keep) {
      kept++
    } else {
      fs.rmSync(item.path, { recursive: true, force: true })
    }
  }
}

function resolveBundleRoot(extractRoot) {
  if (fs.existsSync(path.join(extractRoot, 'manifest.json')) && fs.existsSync(path.join(extractRoot, 'catalog'))) {
    return { kind: 'full', rootDir: extractRoot }
  }
  if (fs.existsSync(path.join(extractRoot, 'plugin.json')) && fs.existsSync(path.join(extractRoot, 'skills'))) {
    return { kind: 'plugin', rootDir: extractRoot }
  }
  const topEntries = fs.readdirSync(extractRoot, { withFileTypes: true }).filter((d) => d.isDirectory())
  if (topEntries.length === 1) {
    const sub = path.join(extractRoot, topEntries[0].name)
    if (fs.existsSync(path.join(sub, 'manifest.json')) && fs.existsSync(path.join(sub, 'catalog'))) {
      return { kind: 'full', rootDir: sub }
    }
    if (fs.existsSync(path.join(sub, 'plugin.json')) && fs.existsSync(path.join(sub, 'skills'))) {
      return { kind: 'plugin', rootDir: sub }
    }
  }
  throw new AgkError('Unrecognized Ple Antigravity Open archive layout', 4, 'INVALID_ARCHIVE')
}

function preparePending(pending, cfg, opts, tempDir) {
  if (!opts.from) {
    const rendered = render(pending, cfg)
    return {
      version: manifest.version,
      incomingConfig: opts.incomingConfig || null,
      sourceType: 'local-catalog',
      selected: rendered.selected
    }
  }

  const archivePath = path.resolve(opts.from)
  if (!fs.existsSync(archivePath)) {
    throw new AgkError(`Bundle archive not found: ${archivePath}`, 4, 'ARCHIVE_MISSING')
  }
  if (opts.sha256) verifyChecksum(archivePath, opts.sha256)
  if (opts.signature) {
    verifyBundleSignature({
      archivePath,
      signaturePath: opts.signature,
      trustedKeys: opts.trustedKeys || cfg.trustedKeys || []
    })
  }

  const extractRoot = path.join(tempDir, 'bundle')
  extractZip(archivePath, extractRoot)
  const detected = resolveBundleRoot(extractRoot)

  if (detected.kind === 'full') {
    const bundleManifest = readJsonSafe(path.join(detected.rootDir, 'manifest.json'), {})
    const rendered = render(pending, { ...cfg, catalogDir: path.join(detected.rootDir, 'catalog') })
    const defaultCfgPath = path.join(detected.rootDir, 'packaging', 'default-config.json')
    const bundleCfg = readJsonSafe(defaultCfgPath, null)
    return {
      version: String(bundleManifest.version || manifest.version),
      incomingConfig: opts.incomingConfig || bundleCfg,
      sourceType: 'full-archive',
      selected: rendered.selected
    }
  }

  const pluginMeta = readJsonSafe(path.join(detected.rootDir, 'plugin.json'), {})
  fs.cpSync(detected.rootDir, pending, { recursive: true })
  const skillDir = path.join(pending, 'skills')
  const selected = fs.existsSync(skillDir)
    ? fs.readdirSync(skillDir).filter((x) => x.startsWith('agk-') && fs.existsSync(path.join(skillDir, x, 'SKILL.md'))).sort()
    : []
  return {
    version: String(pluginMeta.version || manifest.version),
    incomingConfig: opts.incomingConfig || null,
    sourceType: 'plugin-archive',
    selected
  }
}

export function lifecycle(cmd, workspace, flags = {}, apply = false, transaction, extraOpts = {}) {
  const opts = typeof extraOpts === 'function' ? { inject: extraOpts } : (extraOpts || {})
  const inject = opts.inject || (() => {})
  const renameOp = opts.renameFn || fs.renameSync

  const dir = path.resolve(workspace)
  scope(dir, true)

  const home = opts.home || process.env.AGK_HOME || os.homedir()
  const cfgResult = config(dir, flags, process.env, home)
  const cfg = cfgResult.value
  const effectiveScope = opts.scope || cfg.scope || 'workspace'
  const stateBaseDir = effectiveScope === 'user' ? path.resolve(home) : dir

  const at = (f) => target(stateBaseDir, '.agk/' + f)
  const current = at('plugin')
  const meta = at('installed.json')
  const lock = at('install.lock')
  const journalPath = at('journal.json')
  const configPath = at('config.json')
  const configBasePath = at('config.base.json')

  const old = readJsonSafe(meta, null)
  const incompleteJournal = (() => {
    const j = readJsonSafe(journalPath, null)
    if (!j || j.status === 'committed' || j.status === 'rolled_back' || j.status === 'repaired') return null
    return j
  })()

  const before = snapshot(current)
  const conflict = old ? (!fs.existsSync(current) || before !== old.digest) : fs.existsSync(current)

  if (cmd === 'doctor') {
    const envReport = detectEnvironment(stateBaseDir, cfgResult, opts)
    const ok = !conflict && !fs.existsSync(lock) && !incompleteJournal && envReport.missingCritical.length === 0
    const recommendedExitCode = !ok
      ? (!envReport.writable || !envReport.diskOk ? 7 : (!envReport.checks.node.ok || !envReport.checks.git.ok ? 3 : 5))
      : 0
    return {
      ok,
      command: 'doctor',
      installed: !!old,
      conflict,
      locked: fs.existsSync(lock),
      incompleteJournal,
      runtime: process.version,
      platform: cfg.platform,
      profile: cfg.profile,
      scope: effectiveScope,
      version: old?.version || null,
      ...envReport,
      recommendedExitCode
    }
  }

  if (cmd === 'status') {
    const wsNative = target(dir, '.agents/plugins/antigravity-kit')
    return {
      ok: !conflict && !fs.existsSync(lock) && !incompleteJournal,
      command: 'status',
      installed: !!old,
      version: old?.version || null,
      profile: old?.profile || cfg.profile,
      platform: old?.platform || cfg.platform,
      scope: old?.scope || effectiveScope,
      conflict,
      locked: fs.existsSync(lock),
      incompleteJournal,
      backupsCount: listBackups(at('backups')).length,
      latestTransaction: old?.transaction || null,
      nativeWorkspaceSynced: Boolean(old?.managedWorkspacePlugin && fs.existsSync(wsNative)),
      catalogSkillsCount: allCatalogSkills.length
    }
  }

  if (cmd === 'verify') {
    const baseOk = !conflict && !fs.existsSync(lock) && !incompleteJournal && !!old
    const res = {
      ok: baseOk,
      installed: !!old,
      conflict,
      locked: fs.existsSync(lock),
      incompleteJournal: !!incompleteJournal,
      runtime: process.version,
      platform: cfg.platform,
      version: old?.version
    }
    if (opts.full && old && fs.existsSync(current)) {
      const deep = verifyRenderedPluginDeep(current, old)
      res.full = true
      res.checkedFiles = deep.checkedFiles
      res.fullErrors = deep.errors
      res.ok = baseOk && deep.valid
    }
    return res
  }

  if (cmd === 'init') {
    const initialConfig = {
      schemaVersion: 1,
      platform: cfg.platform || 'antigravity',
      profile: cfg.profile || 'core',
      scope: effectiveScope,
      paths: cfg.paths || { docs: 'docs', plans: 'plans' },
      privacyBlock: true,
      telemetry: cfg.telemetry || { enabled: false, retentionDays: 14 }
    }
    validateConfig(initialConfig)
    const exists = fs.existsSync(configPath)
    if (!apply) {
      return { ok: true, command: 'init', applied: false, exists, configPath, config: redactConfigValue(initialConfig) }
    }
    probeWritePermission(stateBaseDir, opts.simulateReadOnly)
    fs.mkdirSync(at('state'), { recursive: true })
    fs.mkdirSync(at('logs'), { recursive: true })
    fs.mkdirSync(at('backups'), { recursive: true })
    if (!exists || opts.force) {
      writeJsonAtomic(configPath, initialConfig)
    }
    if (!fs.existsSync(configBasePath) || opts.force) {
      writeJsonAtomic(configBasePath, initialConfig)
    }
    return { ok: true, command: 'init', applied: true, exists, configPath, config: redactConfigValue(initialConfig) }
  }

  if (cmd === 'repair') {
    const hasStaleLock = fs.existsSync(lock)
    const needsRepair = Boolean(incompleteJournal || hasStaleLock)
    if (!apply) {
      return { ok: true, command: 'repair', applied: false, needsRepair, staleLock: hasStaleLock, incompleteJournal }
    }
    probeWritePermission(stateBaseDir, opts.simulateReadOnly)
    let actionTaken = 'none'
    if (incompleteJournal) {
      const archPlugin = incompleteJournal.archive ? path.join(incompleteJournal.archive, 'plugin') : null
      if (archPlugin && fs.existsSync(archPlugin)) {
        if (fs.existsSync(current)) fs.rmSync(current, { recursive: true, force: true })
        withRetry(() => renameOp(archPlugin, current), opts)
        if (incompleteJournal.previous) {
          writeJsonAtomic(meta, incompleteJournal.previous)
        } else if (fs.existsSync(meta)) {
          fs.unlinkSync(meta)
        }
        actionTaken = 'restored-backup-from-journal'
      } else if (!old && fs.existsSync(current)) {
        fs.rmSync(current, { recursive: true, force: true })
        actionTaken = 'cleaned-incomplete-install'
      } else if (old && fs.existsSync(current) && snapshot(current) === old.digest) {
        actionTaken = 'verified-existing-state'
      }
      writeJsonAtomic(journalPath, { ...incompleteJournal, status: 'repaired', repairedAt: new Date().toISOString(), actionTaken })
    }
    if (fs.existsSync(lock)) {
      fs.unlinkSync(lock)
      if (actionTaken === 'none') actionTaken = 'cleared-stale-lock'
    }
    fs.rmSync(at('staging'), { recursive: true, force: true })
    return { ok: true, command: 'repair', applied: true, repaired: needsRepair, actionTaken }
  }

  if (cmd === 'uninstall') {
    const wsNative = target(dir, '.agents/plugins/antigravity-kit')
    if (!old && !fs.existsSync(current)) {
      return { ok: true, command: 'uninstall', applied: false, installed: false, removed: [] }
    }
    if (conflict && !opts.force) {
      throw new AgkError('Unmanaged or edited installation. Preserve local files and resolve conflict.', 5, 'INSTALL_CONFLICT')
    }
    const planned = [current, meta, configBasePath, journalPath, at('backups'), at('staging')]
    if (old?.managedWorkspacePlugin && fs.existsSync(wsNative)) planned.push(wsNative)
    if (!apply) {
      return {
        ok: true,
        command: 'uninstall',
        applied: false,
        installed: !!old,
        willRemove: planned.filter((p) => fs.existsSync(p)).map((p) => path.relative(stateBaseDir, p).replaceAll('\\', '/')),
        preserved: ['.agk/config.json', '.agk/config.local.json', '.agk/logs', '.agk/state', cfg.paths?.plans || 'plans', cfg.paths?.docs || 'docs']
      }
    }
    probeWritePermission(stateBaseDir, opts.simulateReadOnly)
    fs.mkdirSync(path.dirname(lock), { recursive: true })
    try {
      fs.writeFileSync(lock, randomUUID(), { flag: 'wx' })
    } catch (e) {
      if (e?.code === 'EEXIST') throw new AgkError('Concurrent operation in progress (.agk/install.lock)', 6, 'LOCKED')
      throw mapFsError(e)
    }
    const removed = []
    try {
      for (const p of planned) {
        if (fs.existsSync(p)) {
          withRetry(() => fs.rmSync(p, { recursive: true, force: true }), opts)
          removed.push(path.relative(stateBaseDir, p).replaceAll('\\', '/'))
        }
      }
      // Clean empty .agents/plugins parent if we emptied it
      const wsPluginsDir = target(dir, '.agents/plugins')
      if (fs.existsSync(wsPluginsDir) && fs.readdirSync(wsPluginsDir).length === 0) fs.rmdirSync(wsPluginsDir)
      const wsAgentsDir = target(dir, '.agents')
      if (fs.existsSync(wsAgentsDir) && fs.readdirSync(wsAgentsDir).length === 0) fs.rmdirSync(wsAgentsDir)
    } finally {
      if (fs.existsSync(lock)) fs.unlinkSync(lock)
    }
    return { ok: true, command: 'uninstall', applied: true, installed: false, removed }
  }

  if (conflict) throw new AgkError('Unmanaged or edited installation. Preserve local files and resolve conflict.', 5, 'INSTALL_CONFLICT')
  if (!['install', 'update', 'rollback'].includes(cmd)) throw new AgkError('Invalid transaction', 2, 'INVALID_COMMAND')
  if (cmd !== 'install' && !old) throw new AgkError('Missing installation', 2, 'MISSING_INSTALLATION')

  const reverting = cmd === 'rollback'
  if (reverting && (!/^[0-9a-f-]{36}$/.test(transaction) || transaction !== old.transaction)) {
    throw new AgkError('Invalid rollback ID', 2, 'INVALID_ROLLBACK_ID')
  }

  const backup = reverting ? at('backups/' + transaction) : null
  const prior = reverting ? readJsonSafe(target(backup, 'previous.json'), null) : null
  if (reverting && !fs.existsSync(target(backup, 'previous.json'))) {
    throw new AgkError('Missing rollback metadata', 2, 'MISSING_BACKUP')
  }

  const id = randomUUID()
  if (apply) {
    probeDiskSpace(stateBaseDir, opts.minDiskBytes ?? 5 * 1024 * 1024)
    probeWritePermission(stateBaseDir, opts.simulateReadOnly)
    try {
      fs.mkdirSync(at('staging'), { recursive: true })
    } catch (e) {
      throw mapFsError(e)
    }
  }
  const temp = fs.mkdtempSync(path.join(apply ? at('staging') : os.tmpdir(), 'agk-'))
  const pending = path.join(temp, 'plugin')
  let locked = false
  let restoreNeeded = false
  let moved = false
  let activated = false
  const archive = at('backups/' + id)

  try {
    let prepMeta = { version: prior?.version || manifest.version, incomingConfig: null, sourceType: reverting ? 'backup' : 'local-catalog', selected: prior?.selected || null }
    if (reverting) {
      if (prior) {
        const source = target(backup, 'plugin')
        if (snapshot(source) !== prior.digest) throw new AgkError('Invalid backup', 5, 'CORRUPT_BACKUP')
        fs.cpSync(source, pending, { recursive: true })
      }
    } else {
      prepMeta = preparePending(pending, cfg, opts, temp)
    }

    if (cmd === 'update' && old?.version && !opts.force && compareVersions(prepMeta.version, old.version) < 0) {
      throw new AgkError(`Downgrade blocked (${old.version} -> ${prepMeta.version}); pass --force or use rollback`, 5, 'DOWNGRADE_BLOCKED')
    }

    let mergedConfigToWrite = null
    if (cmd === 'update' && prepMeta.incomingConfig) {
      const baseCfg = readJsonSafe(configBasePath, {})
      const localCfg = readJsonSafe(configPath, {})
      const mergeRes = threeWayMerge(baseCfg, localCfg, prepMeta.incomingConfig)
      if (mergeRes.conflicts.length > 0 && !opts.force) {
        throw new AgkError(
          'Configuration conflict during update: ' + mergeRes.conflicts.map((c) => c.key).join(', '),
          5,
          'CONFIG_CONFLICT',
          { conflicts: mergeRes.conflicts }
        )
      }
      validateConfig(mergeRes.merged)
      mergedConfigToWrite = { merged: mergeRes.merged, nextBase: prepMeta.incomingConfig }
    }

    const next = snapshot(pending)
    const change = next !== before || !old
    const result = {
      ok: true,
      change,
      applied: false,
      transaction: old?.transaction,
      digest: next,
      version: prepMeta.version,
      sourceType: prepMeta.sourceType
    }
    if (!apply || !change) return result
    if (old && cmd === 'install') throw new AgkError('Use update to modify an existing installation', 5, 'ALREADY_INSTALLED')

    probeDiskSpace(stateBaseDir, opts.minDiskBytes ?? 5 * 1024 * 1024)
    probeWritePermission(stateBaseDir, opts.simulateReadOnly)

    fs.mkdirSync(path.dirname(lock), { recursive: true })
    try {
      fs.writeFileSync(lock, id, { flag: 'wx' })
      locked = true
    } catch (e) {
      if (e?.code === 'EEXIST') throw new AgkError('Concurrent operation in progress (.agk/install.lock)', 6, 'LOCKED')
      throw mapFsError(e)
    }

    if (snapshot(current) !== before || JSON.stringify(readJsonSafe(meta, null)) !== JSON.stringify(old)) {
      throw new AgkError('Installation changed concurrently', 6, 'RACE_DETECTED')
    }

    writeJsonAtomic(journalPath, {
      transaction: id,
      cmd,
      status: 'preparing',
      startedAt: new Date().toISOString(),
      target: current,
      archive,
      previous: old,
      expectedDigest: next
    })

    fs.mkdirSync(archive, { recursive: true })
    fs.writeFileSync(path.join(archive, 'previous.json'), JSON.stringify(old), { flag: 'wx' })
    if (old) {
      withRetry(() => renameOp(current, path.join(archive, 'plugin')), opts)
      moved = true
    }
    writeJsonAtomic(journalPath, {
      transaction: id,
      cmd,
      status: 'backed_up',
      startedAt: new Date().toISOString(),
      target: current,
      archive,
      previous: old,
      expectedDigest: next
    })

    restoreNeeded = true
    if (fs.existsSync(pending)) {
      withRetry(() => renameOp(pending, current), opts)
      activated = true
    }
    writeJsonAtomic(journalPath, {
      transaction: id,
      cmd,
      status: 'activated',
      startedAt: new Date().toISOString(),
      target: current,
      archive,
      previous: old,
      expectedDigest: next
    })

    inject()
    if (snapshot(current) !== next) throw new AgkError('Verification failed', 5, 'VERIFY_FAILED')

    let managedWorkspacePlugin = false
    const wsNative = target(dir, '.agents/plugins/antigravity-kit')
    if (effectiveScope === 'workspace' && cfg.platform === 'antigravity' && opts.syncWorkspacePlugin !== false) {
      if (fs.existsSync(current)) {
        fs.mkdirSync(path.dirname(wsNative), { recursive: true })
        fs.rmSync(wsNative, { recursive: true, force: true })
        fs.cpSync(current, wsNative, { recursive: true })
        managedWorkspacePlugin = true
      } else if (fs.existsSync(wsNative) && old?.managedWorkspacePlugin) {
        fs.rmSync(wsNative, { recursive: true, force: true })
      }
    }

    if (mergedConfigToWrite) {
      writeJsonAtomic(configPath, mergedConfigToWrite.merged)
      writeJsonAtomic(configBasePath, mergedConfigToWrite.nextBase)
    } else if (cmd === 'install' && !fs.existsSync(configBasePath)) {
      writeJsonAtomic(configBasePath, {
        schemaVersion: cfg.schemaVersion,
        platform: cfg.platform,
        profile: cfg.profile,
        scope: effectiveScope,
        paths: cfg.paths,
        privacyBlock: true
      })
    }

    const fileHashes = reverting ? prior?.fileHashes : collectFileHashes(current)
    const state = reverting
      ? prior
      : {
          version: prepMeta.version,
          digest: next,
          transaction: id,
          profile: cfg.profile,
          platform: cfg.platform,
          scope: effectiveScope,
          managedWorkspacePlugin,
          selected: prepMeta.selected,
          fileHashes,
          installedAt: new Date().toISOString()
        }

    if (state) {
      fs.writeFileSync(path.join(temp, 'state.json'), JSON.stringify(state))
      fs.renameSync(path.join(temp, 'state.json'), meta)
    } else if (fs.existsSync(meta)) {
      fs.unlinkSync(meta)
    }

    writeJsonAtomic(journalPath, {
      transaction: id,
      cmd,
      status: 'committed',
      finishedAt: new Date().toISOString(),
      target: current,
      expectedDigest: next
    })
    restoreNeeded = false
    pruneBackups(at('backups'), 2, id)

    return { ...result, applied: true, transaction: state?.transaction, managedWorkspacePlugin }
  } catch (e) {
    if (restoreNeeded) {
      try {
        if (activated && fs.existsSync(current)) renameOp(current, path.join(archive, 'failed'))
        if (moved && fs.existsSync(path.join(archive, 'plugin'))) renameOp(path.join(archive, 'plugin'), current)
        writeJsonAtomic(journalPath, {
          transaction: id,
          cmd,
          status: 'rolled_back',
          error: e?.message || String(e),
          rolledBackAt: new Date().toISOString()
        })
      } catch (restoreErr) {
        writeJsonAtomic(journalPath, {
          transaction: id,
          cmd,
          status: 'failed',
          error: e?.message || String(e),
          restoreError: restoreErr?.message || String(restoreErr),
          archive,
          previous: old
        })
      }
      restoreNeeded = false
    }
    throw mapFsError(e)
  } finally {
    if (locked && !restoreNeeded && fs.existsSync(lock)) {
      try { fs.unlinkSync(lock) } catch {}
    }
    fs.rmSync(temp, { recursive: true, force: true })
  }
}
