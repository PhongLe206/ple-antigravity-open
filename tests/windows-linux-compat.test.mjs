import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { planFile, target } from '../core/paths.mjs'
import { config } from '../core/config.mjs'
import { createPlan, planStatus } from '../core/plans.mjs'
import { createZip, listZipEntries, extractZip } from '../core/zip.mjs'
import { generateDashboard } from '../dashboard/generator.mjs'

test('cross-platform Unicode Vietnamese paths, spaces, parentheses, CRLF, and UTF-8 BOM', (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'agk-compat-'))
  t.after(() => fs.rmSync(base, { recursive: true, force: true }))
  const ws = path.join(base, 'Dự án (v1) - kiểm thử')
  fs.mkdirSync(path.join(ws, '.agk'), { recursive: true })

  // UTF-8 BOM + CRLF in .agk/config.json
  const cfgText = '\uFEFF{\r\n  "schemaVersion": 1,\r\n  "platform": "antigravity",\r\n  "profile": "core",\r\n  "paths": { "docs": "tai-lieu", "plans": "ke-hoach" },\r\n  "privacyBlock": true\r\n}\r\n'
  fs.writeFileSync(path.join(ws, '.agk/config.json'), cfgText, 'utf8')
  const loaded = config(ws)
  assert.equal(loaded.value.platform, 'antigravity')
  assert.equal(loaded.value.paths.plans, 'ke-hoach')

  const created = createPlan({ workspace: ws, title: 'Kế hoạch Tiếng Việt', phases: ['Phân tích', 'Triển khai'] })
  assert.equal(created.ok, true)
  const status = planStatus({ workspace: ws })
  assert.equal(status.plans.length, 1)
  assert.equal(status.plans[0].phases.length, 2)

  const html = generateDashboard(ws)
  assert.ok(html.includes('Ple Antigravity Open'))
})

test('case sensitivity and path safety across Windows and POSIX', (t) => {
  assert.equal(planFile('C:\\Users\\Demo\\PLAN.MD', true), true)
  assert.equal(planFile('/tmp/demo/PLAN.MD', false), false)
  assert.equal(planFile('/tmp/demo/plan.md', false), true)

  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'agk-sym-'))
  t.after(() => fs.rmSync(base, { recursive: true, force: true }))
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'agk-out-'))
  t.after(() => fs.rmSync(outside, { recursive: true, force: true }))

  if (process.platform === 'win32') {
    fs.symlinkSync(outside, path.join(base, 'junc'), 'junction')
    assert.throws(() => target(base, 'junc/secret.txt'), /Unexpected link/)
  } else {
    fs.symlinkSync(outside, path.join(base, 'sym'))
    assert.throws(() => target(base, 'sym/secret.txt'), /Unexpected link/)
  }
})

test('ZIP archive preserves POSIX executable bit metadata across platforms', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agk-zipmode-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))

  const zipPath = path.join(dir, 'exec-check.zip')
  createZip([
    { name: 'installers/install.sh', data: Buffer.from('#!/usr/bin/env bash\necho ok\n', 'utf8'), executable: true },
    { name: 'README.md', data: Buffer.from('# Doc\n', 'utf8'), executable: false }
  ], zipPath)

  const { entries } = listZipEntries(zipPath)
  const shEntry = entries.find((e) => e.name === 'installers/install.sh')
  const mdEntry = entries.find((e) => e.name === 'README.md')
  assert.equal(shEntry.executable, true)
  assert.equal(mdEntry.executable, false)

  const outDir = path.join(dir, 'extracted')
  extractZip(zipPath, outDir)
  assert.ok(fs.existsSync(path.join(outDir, 'installers/install.sh')))
  if (process.platform !== 'win32') {
    const mode = fs.statSync(path.join(outDir, 'installers/install.sh')).mode & 0o777
    assert.equal(mode & 0o111, 0o111)
  }
})
