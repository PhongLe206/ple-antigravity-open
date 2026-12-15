import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { kitRoot } from '../core/scope.mjs'

const cliPath = path.join(kitRoot, 'bin', 'agk.mjs')

function runCli(args, cwd = kitRoot) {
  const res = spawnSync(process.execPath, [cliPath, ...args], {
    cwd,
    encoding: 'utf8',
    timeout: 60000,
    windowsHide: true,
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' }
  })
  return res
}

function makeGitWorkspace(t) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'agk-cli-'))
  t.after(() => fs.rmSync(d, { recursive: true, force: true }))
  assert.equal(spawnSync('git', ['init', '-q'], { cwd: d }).status, 0)
  return d
}

test('cli version, help, and argument validation', () => {
  const ver = runCli(['--version'])
  assert.equal(ver.status, 0)
  assert.equal(ver.stdout.trim(), '1.0')

  const help = runCli(['--help'])
  assert.equal(help.status, 0)
  for (const word of ['init', 'install', 'update', 'rollback', 'uninstall', 'repair', 'verify', 'doctor', 'status', 'config', 'skills', 'agents', 'hooks', 'plan', 'dashboard']) {
    assert.ok(help.stdout.includes(word), `Missing ${word} in help`)
  }

  const badConflict = runCli(['install', '--workspace', '.', '--apply', '--dry-run'])
  assert.equal(badConflict.status, 2)

  const missingWs = runCli(['install'])
  assert.equal(missingWs.status, 2)
})

test('cli full lifecycle, config, skills, agents, hooks, plan, and dashboard', (t) => {
  const ws = makeGitWorkspace(t)
  fs.writeFileSync(path.join(ws, 'user-notes.txt'), 'keep me intact', 'utf8')

  const doc = runCli(['doctor', '--workspace', ws, '--json'])
  assert.equal(doc.status, 0, doc.stderr)
  assert.equal(JSON.parse(doc.stdout).ok, true)

  const initRes = runCli(['init', '--workspace', ws, '--platform', 'antigravity', '--profile', 'core', '--apply'])
  assert.equal(initRes.status, 0, initRes.stderr)
  assert.ok(fs.existsSync(path.join(ws, '.agk/config.json')))

  const dry = runCli(['install', '--workspace', ws, '--dry-run'])
  assert.equal(dry.status, 0, dry.stderr)
  assert.equal(JSON.parse(dry.stdout).applied, false)

  const inst = runCli(['install', '--workspace', ws, '--platform', 'antigravity', '--profile', 'core', '--apply'])
  assert.equal(inst.status, 0, inst.stderr)
  const instJson = JSON.parse(inst.stdout)
  assert.equal(instJson.applied, true)
  assert.ok(fs.existsSync(path.join(ws, '.agk/plugin/plugin.json')))
  assert.ok(fs.existsSync(path.join(ws, '.agents/plugins/antigravity-kit/plugin.json')))

  const st = runCli(['status', '--workspace', ws])
  assert.equal(st.status, 0, st.stderr)
  const stJson = JSON.parse(st.stdout)
  assert.equal(stJson.installed, true)
  assert.equal(stJson.nativeWorkspaceSynced, true)

  const verFull = runCli(['verify', '--workspace', ws, '--full'])
  assert.equal(verFull.status, 0, verFull.stderr)
  const verJson = JSON.parse(verFull.stdout)
  assert.equal(verJson.ok, true)
  assert.equal(verJson.full, true)
  assert.deepEqual(verJson.fullErrors, [])

  for (const sub of ['show', 'validate', 'explain']) {
    const cfgRes = runCli(['config', sub, '--workspace', ws])
    assert.equal(cfgRes.status, 0, cfgRes.stderr)
  }

  const skList = JSON.parse(runCli(['skills', 'list', '--workspace', ws]).stdout)
  assert.equal(skList.total, 88)
  const skInfo = JSON.parse(runCli(['skills', 'info', 'agk-plan', '--workspace', ws]).stdout)
  assert.equal(skInfo.skill.id, 'agk-plan')
  assert.equal(runCli(['skills', 'validate', '--workspace', ws]).status, 0)
  assert.equal(runCli(['skills', 'disable', 'agk-pdf', '--workspace', ws]).status, 0)
  assert.equal(runCli(['skills', 'enable', 'agk-pdf', '--workspace', ws]).status, 0)
  assert.equal(runCli(['skills', 'update', '--workspace', ws]).status, 0)

  const agVal = runCli(['agents', 'validate'])
  assert.equal(agVal.status, 0, agVal.stderr)
  assert.equal(JSON.parse(agVal.stdout).count, 13)

  const hkVal = runCli(['hooks', 'validate'])
  assert.equal(hkVal.status, 0, hkVal.stderr)
  const hkTest = JSON.parse(runCli(['hooks', 'test', '--event', 'PreToolUse', '--workspace', ws]).stdout)
  assert.equal(hkTest.ok, true)
  assert.equal(hkTest.decision, 'deny')

  const pCreate = JSON.parse(runCli(['plan', 'create', '--workspace', ws, '--title', 'Auth Flow', '--phases', 'Spec,Code,Verify']).stdout)
  assert.equal(pCreate.ok, true)
  assert.equal(runCli(['plan', 'status', '--workspace', ws, '--dir', pCreate.planDir]).status, 0)
  assert.equal(runCli(['plan', 'check', '1', '--workspace', ws, '--dir', pCreate.planDir]).status, 0)
  assert.equal(runCli(['plan', 'uncheck', '1', '--workspace', ws, '--dir', pCreate.planDir]).status, 0)
  const pAdd = JSON.parse(runCli(['plan', 'add-phase', '--workspace', ws, '--dir', pCreate.planDir, '--title', 'Release']).stdout)
  assert.equal(pAdd.phase, 4)

  const dashRes = runCli(['dashboard', '--workspace', ws, '--export', 'my-dash.html'])
  assert.equal(dashRes.status, 0, dashRes.stderr)
  assert.ok(fs.existsSync(path.join(ws, 'my-dash.html')))

  const upd = runCli(['update', '--workspace', ws, '--profile', 'full', '--apply'])
  assert.equal(upd.status, 0, upd.stderr)
  const updJson = JSON.parse(upd.stdout)
  assert.equal(updJson.applied, true)

  const rb = runCli(['rollback', '--workspace', ws, '--transaction', updJson.transaction, '--apply'])
  assert.equal(rb.status, 0, rb.stderr)
  assert.equal(JSON.parse(rb.stdout).digest, instJson.digest)

  fs.writeFileSync(path.join(ws, '.agk/install.lock'), 'stale-lock', 'utf8')
  const rep = runCli(['repair', '--workspace', ws, '--apply'])
  assert.equal(rep.status, 0, rep.stderr)
  assert.ok(!fs.existsSync(path.join(ws, '.agk/install.lock')))

  const uninst = runCli(['uninstall', '--workspace', ws, '--apply'])
  assert.equal(uninst.status, 0, uninst.stderr)
  assert.ok(!fs.existsSync(path.join(ws, '.agk/plugin')))
  assert.ok(!fs.existsSync(path.join(ws, '.agents/plugins/antigravity-kit')))
  assert.ok(fs.existsSync(path.join(ws, '.agk/config.json')))
  assert.equal(fs.readFileSync(path.join(ws, 'user-notes.txt'), 'utf8'), 'keep me intact')
  assert.ok(fs.existsSync(path.join(pCreate.planDir, 'plan.md')))
})
