import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  buildRegistry,
  loadRegistryState,
  saveRegistryState,
  quarantineSkill,
  unquarantineSkill,
  recordSkillExecution
} from '../core/registry.mjs'

test('skill registry exposes 17 fields, 10 lifecycle stages, quarantine, and execution telemetry', (t) => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'agk-reg-'))
  t.after(() => fs.rmSync(ws, { recursive: true, force: true }))

  const reg = buildRegistry(ws, { profile: 'full' })
  assert.deepEqual(reg.lifecycleStages, [
    'Discover', 'Validate', 'Register', 'Enable', 'Execute',
    'Monitor', 'Update', 'Disable', 'Quarantine', 'Remove'
  ])
  assert.equal(reg.total, 88)
  assert.equal(reg.healthy, 88)
  assert.equal(reg.errored, 0)

  const requiredFields = [
    'id', 'name', 'version', 'description', 'category', 'tags',
    'dependencies', 'runtime', 'platforms', 'enabled', 'permissions',
    'checksum', 'health', 'lastValidation', 'errors', 'tokenBudget', 'license'
  ]
  for (const field of requiredFields) {
    assert.ok(Object.hasOwn(reg.skills[0], field), `Missing field ${field}`)
  }

  // Quarantine -> verify disabled & health === 'quarantined' -> Unquarantine
  const qRes = quarantineSkill(ws, 'agk-plan', 'Test quarantine isolation')
  assert.equal(qRes.health, 'quarantined')
  const regAfterQ = buildRegistry(ws, { profile: 'full' })
  const planQ = regAfterQ.skills.find((s) => s.id === 'agk-plan')
  assert.equal(planQ.health, 'quarantined')
  assert.equal(planQ.enabled, false)

  unquarantineSkill(ws, 'agk-plan')
  const regRestored = buildRegistry(ws, { profile: 'full' })
  assert.equal(regRestored.skills.find((s) => s.id === 'agk-plan').health, 'healthy')

  // Execution tracking + disable state
  const exec = recordSkillExecution(ws, 'agk-cook', true, 42)
  assert.equal(exec.runs, 1)
  assert.equal(exec.failures, 0)

  const st = loadRegistryState(ws)
  st.disabled = ['agk-pdf']
  saveRegistryState(ws, st)
  const regDisabled = buildRegistry(ws, { profile: 'full' })
  assert.equal(regDisabled.skills.find((s) => s.id === 'agk-pdf').enabled, false)
})
