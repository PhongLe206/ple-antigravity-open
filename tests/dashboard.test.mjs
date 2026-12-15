import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { generateDashboard, collectDashboardSnapshot } from '../dashboard/generator.mjs'
import { startDashboardServer } from '../dashboard/server.mjs'
import { recordEvent, readEvents, exportSafeMetrics, clearMetrics } from '../core/events.mjs'

test('dashboard generates 12 tabs offline with XSS sanitization and privacy-safe metrics', (t) => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'agk-dash-'))
  t.after(() => fs.rmSync(ws, { recursive: true, force: true }))

  // Opt-out respects AGK_METRICS=0 when config telemetry disabled
  assert.equal(recordEvent(ws, 'doctor', true, 12, {}, { AGK_METRICS: '0' }), false)

  // Opt-in redacts secrets and ignores raw prompt/password/unknown command
  assert.equal(recordEvent(ws, '<script>alert(1)</script>', false, 15, {}, { AGK_METRICS: '1' }), false)
  assert.equal(recordEvent(ws, 'doctor', true, 25, {
    prompt: 'raw user prompt secret',
    password: 'myPassword123',
    profile: 'core'
  }, { AGK_METRICS: '1' }), true)

  const ev = readEvents(ws)
  assert.equal(ev.length, 1)
  assert.equal(ev[0].meta?.prompt, undefined)
  assert.equal(ev[0].meta?.password, undefined)
  assert.equal(ev[0].meta?.profile, 'core')

  const exported = exportSafeMetrics(ws)
  assert.equal(exported.totalEvents, 1)

  const html = generateDashboard(ws)
  const expectedTabs = [
    'Overview', 'Skills', 'Agents', 'Hooks', 'Runtime', 'Token Usage',
    'Performance', 'Test Results', 'Logs', 'Configuration', 'Updates', 'Diagnostics'
  ]
  for (const label of expectedTabs) {
    assert.ok(html.includes(label), `Missing tab ${label}`)
  }
  assert.ok(html.includes('1 lượt'))
  assert.ok(html.includes('N/A'))
  assert.ok(!html.includes('<script>'))
  assert.ok(!html.includes('raw user prompt secret'))
  assert.ok(html.includes('export-json') && html.includes('export-csv'))
  assert.ok(html.includes('theme-toggle'))

  clearMetrics(ws)
  assert.equal(readEvents(ws).length, 0)
})

test('dashboard HTTP server binds 127.0.0.1 read-only and rejects 0.0.0.0', async (t) => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'agk-srv-'))
  t.after(() => fs.rmSync(ws, { recursive: true, force: true }))

  await assert.rejects(
    () => startDashboardServer({ workspace: ws, host: '0.0.0.0', port: 0 }),
    /non-loopback/
  )

  const srv = await startDashboardServer({ workspace: ws, host: '127.0.0.1', port: 0 })
  t.after(() => new Promise((resolve) => srv.server.close(resolve)))
  const base = `http://127.0.0.1:${srv.port}`

  const health = await fetch(`${base}/api/health`)
  assert.equal(health.status, 200)
  const hJson = await health.json()
  assert.equal(hJson.ok, true)
  assert.equal(hJson.service, 'plans-dashboard')

  const plansRes = await fetch(`${base}/api/plans`)
  assert.equal(plansRes.status, 200)
  assert.equal((await plansRes.json()).ok, true)

  const snapRes = await fetch(`${base}/api/snapshot`)
  assert.equal(snapRes.status, 200)
  assert.equal((await snapRes.json()).tabs.length, 12)

  const rootRes = await fetch(`${base}/`)
  assert.equal(rootRes.status, 200)
  const rootHtml = await rootRes.text()
  assert.ok(rootHtml.includes('Ple Antigravity Open'))
  assert.ok(rootHtml.includes('data:image/png;base64,iVBOR'))

  const plansHtml = await fetch(`${base}/plans`)
  assert.equal(plansHtml.status, 200)

  const postRes = await fetch(`${base}/api/health`, { method: 'POST' })
  assert.equal(postRes.status, 405)

  assert.equal(collectDashboardSnapshot(ws).tabs.length, 12)
})
