import test from 'node:test'
import assert from 'node:assert/strict'
import decide from '../catalog/scripts/privacy.cjs'
import { render, profileNames } from '../adapters/antigravity/render.mjs'
import { localCapabilities, inspectLocalWorkspace } from '../adapters/local/index.mjs'
import { supportMatrix } from '../adapters/antigravity/capabilities.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

test('file policy uses the host event contract', () => {
  const run = (AbsolutePath) => decide({ cwd: process.cwd(), toolCall: { args: { AbsolutePath } } })
  for (const f of ['.env', '.env.local', '../data', '.ssh/id', 'a.key']) assert.equal(run(f).decision, 'deny')
  assert.deepEqual(run('.env.example'), {})
  assert.deepEqual(run('manifest.json'), {})
  assert.deepEqual(run(path.resolve('manifest.json')), {})
  assert.equal(run(path.resolve('.env.production')).decision, 'deny')
})

test('profile selection, 9 profiles, and ownership', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agk-render-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  assert.deepEqual(
    profileNames.slice().sort(),
    ['backend', 'core', 'custom', 'design', 'devops', 'frontend', 'full', 'fullstack', 'research']
  )

  const out = path.join(dir, 'plugin')
  const { selected } = render(out, { disabled: ['agk-plan'], enabled: ['agk-pdf'] })
  assert.ok(!selected.includes('agk-plan') && selected.includes('agk-pdf'))
  assert.ok(fs.existsSync(path.join(out, 'assets/logo.png')))
  assert.ok(fs.existsSync(path.join(out, 'agents/agk-planner.md')))
  assert.ok(fs.existsSync(path.join(out, 'rules/agk-overview.md')))
  assert.throws(() => render(out))
  assert.throws(() => render(out, { enabled: ['unknown'] }), /Unknown/)

  const customDir = path.join(dir, 'custom-plugin')
  const customRes = render(customDir, { profile: 'custom', enabled: ['agk-plan'] })
  assert.deepEqual(customRes.selected, ['agk-plan'])
})

test('local adapter and antigravity capability matrix', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agk-cap-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const local = inspectLocalWorkspace(dir)
  assert.equal(local.capabilities.requiresAuth, false)
  assert.equal(localCapabilities().platform, 'local')
  const matrix = supportMatrix()
  assert.deepEqual(matrix.antigravityCli.events, ['SessionStart', 'PreToolUse', 'PostToolUse', 'PreInvocation', 'PostInvocation', 'Stop'])
})
