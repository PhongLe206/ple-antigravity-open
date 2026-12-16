import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { listZipEntries, extractZip } from '../core/zip.mjs'
import { sha256File } from '../core/signing.mjs'
import { validate } from '../tools/metadata.mjs'
import { kitRoot } from '../core/scope.mjs'

test('release ZIP archives satisfy inclusion, metadata, license, CRC-32, and SHA256SUMS integrity', (t) => {
  const distDir = path.join(kitRoot, 'dist')
  const fullZip = path.join(distDir, 'antigravity-kit-2.0.zip')
  const pluginZip = path.join(distDir, 'antigravity-kit-2.0-plugin.zip')
  const sumsPath = path.join(distDir, 'SHA256SUMS.txt')

  assert.ok(fs.existsSync(fullZip), 'Missing dist/antigravity-kit-2.0.zip')
  assert.ok(fs.existsSync(pluginZip), 'Missing dist/antigravity-kit-2.0-plugin.zip')
  assert.ok(fs.existsSync(sumsPath), 'Missing dist/SHA256SUMS.txt')

  // Verify SHA256SUMS matches disk files
  const lines = fs.readFileSync(sumsPath, 'utf8').trim().split(/\r?\n/)
  for (const line of lines) {
    const [hex, file] = line.trim().split(/\s+/)
    assert.equal(sha256File(path.join(distDir, file)).toLowerCase(), hex.toLowerCase(), `SHA256 mismatch for ${file}`)
  }

  // Inspect entries of Full Distribution ZIP
  const fullList = listZipEntries(fullZip).entries.map((e) => e.name)
  assert.ok(fullList.includes('manifest.json'))
  assert.ok(fullList.includes('bin/agk.mjs'))
  assert.ok(fullList.includes('package.json'))
  assert.ok(fullList.includes('package-lock.json'))
  assert.ok(fullList.includes('catalog/skills/THIRD_PARTY_NOTICES.md'))
  assert.ok(fullList.includes('installers/install.ps1'))
  assert.ok(fullList.includes('installers/install.sh'))

  for (const name of fullList) {
    assert.ok(!/(?:^|\/)(?:\.git|node_modules|\.venv|\.runtime|__pycache__|reports|plans|migration|tests|dist)(?:\/|$)/.test(name), `Forbidden path in full ZIP: ${name}`)
    assert.ok(!name.startsWith('docs/project-state/'), `Internal state leaked into full ZIP: ${name}`)
    assert.ok(!/\.(?:pyc|key|pem|pfx|log)$/i.test(name), `Forbidden extension in full ZIP: ${name}`)
  }

  // Verify POSIX executable bit preserved on shell scripts
  const installSh = listZipEntries(fullZip).entries.find((e) => e.name === 'installers/install.sh')
  assert.equal(installSh.executable, true)

  // Extract both ZIPs cleanly to verify CRC-32 and zero repository metadata
  const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'agk-arc-'))
  t.after(() => fs.rmSync(tmpOut, { recursive: true, force: true }))
  const fullExtracted = extractZip(fullZip, path.join(tmpOut, 'full'))
  const pluginExtracted = extractZip(pluginZip, path.join(tmpOut, 'plugin'))
  assert.deepEqual(fullExtracted.slice().sort(), fullList.slice().sort())
  for (const name of fs.readdirSync(path.join(kitRoot,'catalog/skills')).filter(x=>x.startsWith('agk-'))) {
    const entry = 'skills/' + name + '/SKILL.md'
    assert.ok(fullExtracted.includes('catalog/' + entry), entry)
    assert.ok(pluginExtracted.includes(entry), entry)
  }
  assert.ok(pluginExtracted.includes('plugin.json'))
  assert.ok(pluginExtracted.includes('hooks.json'))

  for (const rel of pluginExtracted) {
    const p = path.join(tmpOut, 'plugin', rel)
    const buf = fs.readFileSync(p)
    if (!buf.includes(0)) validate(rel, buf.toString('utf8'))
  }
})
