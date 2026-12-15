import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { runBenchmark } from '../tools/benchmark.mjs'
import { buildSkillIndex, summarizeLogs, ANTIGRAVITY_LIMITS } from '../core/optimizer.mjs'
import { kitRoot } from '../core/scope.mjs'

test('30-task context benchmark verifies >=25% core reduction and separates metric classes', () => {
  const tasks = JSON.parse(fs.readFileSync(path.join(kitRoot, 'tests/benchmark-tasks.json'), 'utf8'))
  assert.ok(tasks.length >= 30)
  assert.equal(new Set(tasks.map((t) => t.domain)).size, 10)

  const summary = runBenchmark({ rounds: 3, writeReport: false })
  assert.equal(summary.taskCount, 30)
  assert.equal(summary.actualMetrics.allSafetyRulesPreserved, true)
  assert.equal(summary.actualMetrics.allWithinAntigravityBudget, true)
  assert.ok(summary.estimatedMetrics.coreMedianReductionPct >= 25)
  assert.equal(summary.estimatedMetrics.meetsCoreReductionTarget, true)
  assert.equal(summary.actualMetrics.fullRoutingSuccessRatePct, 100)
  assert.equal(summary.unavailableMetrics.liveInputTokens, 'N/A')
  assert.equal(summary.unavailableMetrics.liveOutputTokens, 'N/A')
  assert.equal(summary.unavailableMetrics.cachedTokens, 'N/A')
  assert.ok(ANTIGRAVITY_LIMITS.tokenEstimationErrorMargin.includes('±15%'))
})

test('skill index caching invalidates on digest mismatch and summarizeLogs redacts secrets', (t) => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'agk-opt-'))
  t.after(() => fs.rmSync(ws, { recursive: true, force: true }))

  const cold = buildSkillIndex({ workspace: ws, useCache: true })
  assert.equal(cold.cacheHit, false)
  const warm = buildSkillIndex({ workspace: ws, useCache: true })
  assert.equal(warm.cacheHit, true)

  const cacheFile = path.join(ws, '.agk/cache/skill-index.json')
  const tampered = JSON.parse(fs.readFileSync(cacheFile, 'utf8'))
  tampered.catalogDigest = 'stale-digest'
  fs.writeFileSync(cacheFile, JSON.stringify(tampered), 'utf8')

  const rebuilt = buildSkillIndex({ workspace: ws, useCache: true })
  assert.equal(rebuilt.cacheHit, false)
  assert.equal(rebuilt.catalogDigest, cold.catalogDigest)

  const sum = summarizeLogs([
    'INFO start session',
    'ERROR failed with api_key=your_api_key_here',
    'WARN deprecated flag used'
  ])
  assert.equal(sum.errorCount, 1)
  assert.ok(!sum.recentErrors[0].includes('your_api_key_here'))
  assert.ok(sum.recentErrors[0].includes('[REDACTED]'))
})
