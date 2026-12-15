import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { lifecycle, compareVersions } from '../core/lifecycle.mjs'
import { createZip } from '../core/zip.mjs'
import { sha256File } from '../core/signing.mjs'
import { render } from '../adapters/antigravity/render.mjs'

function makeWs(t) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'agk-fault-'))
  t.after(() => fs.rmSync(d, { recursive: true, force: true }))
  assert.equal(spawnSync('git', ['init', '-q'], { cwd: d }).status, 0)
  return d
}

function buildTempPluginZip(tmpRoot, version = '1.0') {
  const pluginDir = path.join(tmpRoot, 'src-plugin')
  render(pluginDir, { profile: 'core' })
  const pjPath = path.join(pluginDir, 'plugin.json')
  const pj = JSON.parse(fs.readFileSync(pjPath, 'utf8'))
  pj.version = version
  fs.writeFileSync(pjPath, JSON.stringify(pj, null, 2), 'utf8')

  const entries = []
  for (const rel of fs.readdirSync(pluginDir, { recursive: true }).sort()) {
    const full = path.join(pluginDir, rel)
    if (fs.statSync(full).isFile()) {
      entries.push({ name: rel.replaceAll('\\', '/'), srcPath: full })
    }
  }
  const zipPath = path.join(tmpRoot, `plugin-${version}.zip`)
  createZip(entries, zipPath)
  return zipPath
}

test('fault 1: interrupted journal mid-update and repair recovery', (t) => {
  const ws = makeWs(t)
  const first = lifecycle('install', ws, { profile: 'core' }, true)
  const update = lifecycle('update', ws, { profile: 'full' }, true)

  // Simulate abrupt kill during update by corrupting current plugin & leaving unfinished journal + lock
  const pluginFile = path.join(ws, '.agk/plugin/plugin.json')
  fs.writeFileSync(pluginFile, '{"corrupted":true', 'utf8')
  const backupsDir = path.join(ws, '.agk/backups')
  const latestBackup = path.join(backupsDir, update.transaction)
  fs.writeFileSync(path.join(ws, '.agk/journal.json'), JSON.stringify({
    transaction: update.transaction,
    cmd: 'update',
    status: 'activated',
    archive: latestBackup,
    previous: { version: '1.0', digest: first.digest, transaction: first.transaction, profile: 'core', platform: 'local', scope: 'workspace' }
  }))
  fs.writeFileSync(path.join(ws, '.agk/install.lock'), 'crashed-pid', 'utf8')

  assert.equal(lifecycle('verify', ws).ok, false)
  const rep = lifecycle('repair', ws, {}, true)
  assert.equal(rep.ok, true)
  assert.equal(rep.actionTaken, 'restored-backup-from-journal')
  assert.equal(lifecycle('verify', ws).ok, true)
})

test('fault 2: transient EBUSY lock retry succeeds, permanent EBUSY rolls back', (t) => {
  const ws = makeWs(t)
  const first = lifecycle('install', ws, { profile: 'core' }, true)

  let attempts = 0
  const transientRename = (src, dst) => {
    if (attempts === 0 && src.includes('staging')) {
      attempts++
      const err = new Error('EBUSY: resource busy')
      err.code = 'EBUSY'
      throw err
    }
    return fs.renameSync(src, dst)
  }
  const resOk = lifecycle('update', ws, { profile: 'full' }, true, null, { renameFn: transientRename, retryDelayMs: 5 })
  assert.equal(resOk.applied, true)

  const permanentRename = (src, dst) => {
    if (src.includes('staging')) {
      const err = new Error('EBUSY: locked forever')
      err.code = 'EBUSY'
      throw err
    }
    return fs.renameSync(src, dst)
  }
  assert.throws(
    () => lifecycle('update', ws, { profile: 'research' }, true, null, { renameFn: permanentRename, retries: 1, retryDelayMs: 5 }),
    (e) => e.exitCode === 7 && e.code === 'FILE_LOCKED'
  )
  assert.equal(lifecycle('verify', ws).ok, true)
  assert.ok(first.digest)
})

test('fault 3 & 4: missing dependency and wrong runtime version fail doctor cleanly', (t) => {
  const ws = makeWs(t)
  const missingGit = lifecycle('doctor', ws, {}, false, null, { probes: { git: null, npm: '11.21.3', python: 'Python 3.12.16', pip: 'pip 26.3', agy: '1.5.21' } })
  assert.equal(missingGit.ok, false)
  assert.equal(missingGit.recommendedExitCode, 3)

  const oldNode = lifecycle('doctor', ws, {}, false, null, { probes: { node: 'v16.14.0', git: 'git version 2.50.0', npm: '11.21.3', python: 'Python 3.12.16', pip: 'pip 26.3', agy: '1.5.21' } })
  assert.equal(oldNode.ok, false)
  assert.equal(oldNode.recommendedExitCode, 3)
})

test('fault 5, 6, 7: corrupt ZIP, ZIP-slip, checksum mismatch, and Ed25519 signature checks', (t) => {
  const ws = makeWs(t)
  const bundleTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agk-bundle-'))
  t.after(() => fs.rmSync(bundleTmp, { recursive: true, force: true }))

  const badZip = path.join(bundleTmp, 'corrupt.zip')
  fs.writeFileSync(badZip, 'not-a-valid-zip-archive', 'utf8')
  assert.throws(() => lifecycle('install', ws, {}, true, null, { from: badZip }), (e) => e.exitCode === 4 && e.code === 'INVALID_ARCHIVE')

  const validZip = buildTempPluginZip(bundleTmp, '1.1')
  assert.throws(
    () => lifecycle('install', ws, {}, true, null, { from: validZip, sha256: '0'.repeat(64) }),
    (e) => e.exitCode === 4 && e.code === 'CHECKSUM_MISMATCH'
  )

  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519')
  const pubPem = publicKey.export({ type: 'spki', format: 'pem' })
  const sigPath = path.join(bundleTmp, 'plugin.sig')
  const sigBuf = crypto.sign(null, fs.readFileSync(validZip), privateKey)
  fs.writeFileSync(sigPath, sigBuf.toString('base64'), 'utf8')

  // Reject when no trusted public keys configured
  assert.throws(
    () => lifecycle('install', ws, {}, true, null, { from: validZip, signature: sigPath }),
    (e) => e.exitCode === 4 && e.code === 'NO_TRUSTED_KEYS'
  )

  // Reject with mismatched public key
  const otherPair = crypto.generateKeyPairSync('ed25519')
  const wrongPubPem = otherPair.publicKey.export({ type: 'spki', format: 'pem' })
  assert.throws(
    () => lifecycle('install', ws, {}, true, null, { from: validZip, signature: sigPath, trustedKeys: [wrongPubPem] }),
    (e) => e.exitCode === 4 && e.code === 'INVALID_SIGNATURE'
  )

  // Succeed with valid SHA-256 and trusted ephemeral public key
  const goodDigest = sha256File(validZip)
  const installed = lifecycle('install', ws, {}, true, null, {
    from: validZip,
    sha256: goodDigest,
    signature: sigPath,
    trustedKeys: [pubPem]
  })
  assert.equal(installed.applied, true)
  assert.equal(installed.version, '1.1')

  // Fault 13 partial: block downgrade 1.1 -> 1.0 unless forced
  const olderZip = buildTempPluginZip(path.join(bundleTmp, 'older'), '1.0')
  assert.equal(compareVersions('1.0', '1.1'), -1)
  assert.throws(
    () => lifecycle('update', ws, {}, true, null, { from: olderZip }),
    (e) => e.exitCode === 5 && e.code === 'DOWNGRADE_BLOCKED'
  )
})

test('fault 8, 9, 10: read-only directory, insufficient disk space, and concurrent lock', (t) => {
  const ws = makeWs(t)
  assert.throws(
    () => lifecycle('install', ws, { profile: 'core' }, true, null, { simulateReadOnly: true }),
    (e) => e.exitCode === 7 && e.code === 'PERMISSION_DENIED'
  )
  assert.throws(
    () => lifecycle('install', ws, { profile: 'core' }, true, null, { minDiskBytes: Number.MAX_SAFE_INTEGER }),
    (e) => e.exitCode === 7 && e.code === 'DISK_FULL'
  )

  if (process.platform !== 'win32') {
    const roDir = makeWs(t)
    fs.chmodSync(roDir, 0o555)
    try {
      assert.throws(
        () => lifecycle('install', roDir, { profile: 'core' }, true),
        (e) => e.exitCode === 7 && e.code === 'PERMISSION_DENIED'
      )
    } finally {
      fs.chmodSync(roDir, 0o755)
    }
  }

  fs.mkdirSync(path.join(ws, '.agk'), { recursive: true })
  fs.writeFileSync(path.join(ws, '.agk/install.lock'), 'other-process', 'utf8')
  assert.throws(
    () => lifecycle('install', ws, { profile: 'core' }, true),
    (e) => e.exitCode === 6 && e.code === 'LOCKED'
  )
})

test('fault 11, 12, 14: 3-way config merge/conflict, repeat idempotency, and safe uninstall', (t) => {
  const ws = makeWs(t)
  const inst = lifecycle('install', ws, { profile: 'core', platform: 'antigravity' }, true)
  assert.equal(inst.applied, true)

  // Repeat identical install is a safe no-op
  const repeat = lifecycle('install', ws, { profile: 'core', platform: 'antigravity' }, true)
  assert.equal(repeat.ok, true)
  assert.equal(repeat.change, false)
  assert.equal(repeat.applied, false)

  // User customizes paths.docs in .agk/config.json; incoming template updates telemetry.retentionDays
  const cfgPath = path.join(ws, '.agk/config.json')
  const basePath = path.join(ws, '.agk/config.base.json')
  const baseCfg = JSON.parse(fs.readFileSync(basePath, 'utf8'))
  const userCfg = { ...baseCfg, paths: { ...baseCfg.paths, docs: 'tai-lieu' } }
  fs.writeFileSync(cfgPath, JSON.stringify(userCfg, null, 2), 'utf8')

  const mergeOk = lifecycle('update', ws, { profile: 'full', platform: 'antigravity' }, true, null, {
    incomingConfig: { ...baseCfg, profile: 'full', telemetry: { enabled: false, retentionDays: 30 } }
  })
  assert.equal(mergeOk.applied, true)
  const mergedOnDisk = JSON.parse(fs.readFileSync(cfgPath, 'utf8'))
  assert.equal(mergedOnDisk.paths.docs, 'tai-lieu')
  assert.equal(mergedOnDisk.telemetry.retentionDays, 30)

  // Conflicting edit on telemetry.retentionDays halts update cleanly
  const userConflictCfg = { ...mergedOnDisk, telemetry: { enabled: false, retentionDays: 7 } }
  fs.writeFileSync(cfgPath, JSON.stringify(userConflictCfg, null, 2), 'utf8')
  assert.throws(
    () => lifecycle('update', ws, { profile: 'core', platform: 'antigravity' }, true, null, {
      incomingConfig: { ...baseCfg, profile: 'full', telemetry: { enabled: false, retentionDays: 60 } }
    }),
    (e) => e.exitCode === 5 && e.code === 'CONFIG_CONFLICT'
  )

  // Uninstall removes managed plugin/backups but preserves user config and personal files
  fs.writeFileSync(path.join(ws, 'custom-user.md'), '# Keep', 'utf8')
  const uninst = lifecycle('uninstall', ws, { platform: 'antigravity' }, true)
  assert.equal(uninst.applied, true)
  assert.ok(!fs.existsSync(path.join(ws, '.agk/plugin')))
  assert.ok(!fs.existsSync(path.join(ws, '.agents/plugins/antigravity-kit')))
  assert.ok(fs.existsSync(cfgPath))
  assert.equal(fs.readFileSync(path.join(ws, 'custom-user.md'), 'utf8'), '# Keep')
})
