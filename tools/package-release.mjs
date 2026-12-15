import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createZip } from '../core/zip.mjs'
import { sha256File } from '../core/signing.mjs'
import { safe, scan, root as kitRoot } from './check-scope.mjs'
import { validate } from './metadata.mjs'
import { render } from '../adapters/antigravity/render.mjs'
import includePolicy from '../packaging/include.json' with { type: 'json' }
import manifest from '../manifest.json' with { type: 'json' }
import pkg from '../package.json' with { type: 'json' }

const distDir = path.join(kitRoot, 'dist')

function cleanStaleTempArtifacts() {
  if (!fs.existsSync(distDir)) return
  for (const name of fs.readdirSync(distDir)) {
    if (name.startsWith('check-') || name === 'failed-partial.tmp' || name.startsWith('stage-')) {
      fs.rmSync(path.join(distDir, name), { recursive: true, force: true })
    }
  }
}

function collectFullDistributionEntries() {
  const { files = [], roots = [], exclude = [], excludeDirs = [] } = includePolicy
  const entries = []
  const seen = new Set()

  function isExcluded(rel) {
    if (exclude.includes(rel)) return true
    if (excludeDirs.some((d) => rel === d || rel.startsWith(d + '/'))) return true
    if (/(?:^|\/)(?:\.git|node_modules|\.venv|\.runtime|__pycache__|reports|plans|migration|tests|dist)(?:\/|$)/.test(rel)) return true
    if (/\.(?:pyc|pyo|log|zip|key|pem|pfx)$/i.test(rel)) return true
    if (/(?:^|\/)\.env(?!\.example$)/.test(rel) || /\.local\./i.test(rel)) return true
    return false
  }

  function addFile(rel) {
    if (seen.has(rel) || isExcluded(rel)) return
    const abs = path.join(kitRoot, rel)
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) return
    safe(kitRoot, rel)
    let data = fs.readFileSync(abs)
    scan(rel, data)
    if (rel.endsWith('.sh')) {
      data = Buffer.from(data.toString('utf8').replace(/\r\n/g, '\n'), 'utf8')
    }
    seen.add(rel)
    entries.push({
      name: rel,
      data,
      executable: rel.endsWith('.sh') || rel === 'bin/agk.mjs'
    })
  }

  for (const f of files) {
    addFile(f.replaceAll('\\', '/'))
  }

  for (const rootFolder of roots) {
    const absRoot = path.join(kitRoot, rootFolder)
    if (!fs.existsSync(absRoot)) continue
    for (const relSub of fs.readdirSync(absRoot, { recursive: true }).sort()) {
      const full = path.join(absRoot, relSub)
      if (fs.lstatSync(full).isSymbolicLink()) throw Error('Forbidden symlink in release root: ' + relSub)
      if (!fs.statSync(full).isFile()) continue
      const rel = `${rootFolder}/${relSub.replaceAll('\\', '/')}`
      addFile(rel)
    }
  }

  return entries
}

function buildPluginZip(outPath) {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'agk-rel-plugin-'))
  try {
    const pluginDir = path.join(tmpRoot, 'plugin')
    const rendered = render(pluginDir, { profile: 'full' })
    const entries = []
    for (const relRaw of fs.readdirSync(pluginDir, { recursive: true }).sort()) {
      const rel = relRaw.replaceAll('\\', '/')
      const full = path.join(pluginDir, rel)
      if (!fs.statSync(full).isFile()) continue
      const data = fs.readFileSync(full)
      if (!data.includes(0)) validate(rel, data.toString('utf8'))
      entries.push({
        name: rel,
        data,
        executable: rel.endsWith('.sh')
      })
    }
    createZip(entries, outPath)
    return { entriesCount: entries.length, selectedSkills: rendered.selected.length }
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true })
  }
}

export function packageRelease() {
  fs.mkdirSync(distDir, { recursive: true })
  cleanStaleTempArtifacts()

  const fullZipPath = path.join(distDir, 'antigravity-kit-1.0.zip')
  const pluginZipPath = path.join(distDir, 'antigravity-kit-1.0-plugin.zip')
  const releaseNotesDest = path.join(distDir, 'release-notes-1.0.md')
  const manifestOutPath = path.join(distDir, 'antigravity-kit-1.0-manifest.json')
  const checksumsPath = path.join(distDir, 'SHA256SUMS.txt')

  const fullEntries = collectFullDistributionEntries()
  const fullZipMeta = createZip(fullEntries, fullZipPath)
  const pluginMeta = buildPluginZip(pluginZipPath)

  fs.copyFileSync(path.join(kitRoot, 'docs', 'release-notes-1.0.md'), releaseNotesDest)

  const artifacts = {
    'antigravity-kit-1.0.zip': {
      kind: 'full-distribution',
      bytes: fs.statSync(fullZipPath).size,
      entries: fullZipMeta.entries,
      sha256: sha256File(fullZipPath)
    },
    'antigravity-kit-1.0-plugin.zip': {
      kind: 'native-antigravity-plugin',
      bytes: fs.statSync(pluginZipPath).size,
      entries: pluginMeta.entriesCount,
      skills: pluginMeta.selectedSkills,
      sha256: sha256File(pluginZipPath)
    },
    'release-notes-1.0.md': {
      kind: 'release-notes',
      bytes: fs.statSync(releaseNotesDest).size,
      sha256: sha256File(releaseNotesDest)
    }
  }

  const releaseManifest = {
    name: manifest.name,
    displayName: manifest.displayName,
    version: manifest.version,
    packageVersion: pkg.version,
    schemaVersion: manifest.schemaVersion,
    releaseStatus: 'public-preview',
    signatureStatus: 'unsigned-no-trusted-key-provided',
    generatedAt: new Date().toISOString(),
    platforms: {
      windows: 'see CI results',
      linux: 'see CI results',
      macos: 'see CI results'
    },
    contents: {
      skills: 88,
      agents: 13,
      rules: 6,
      hooks: 6,
      hookBehaviorsMapped: 14,
      profiles: 9
    },
    artifacts
  }
  fs.writeFileSync(manifestOutPath, JSON.stringify(releaseManifest, null, 2) + '\n', 'utf8')

  const sumFiles = [
    'antigravity-kit-1.0.zip',
    'antigravity-kit-1.0-plugin.zip',
    'antigravity-kit-1.0-manifest.json',
    'release-notes-1.0.md'
  ]
  const sumLines = sumFiles.map((name) => `${sha256File(path.join(distDir, name)).toLowerCase()}  ${name}`)
  fs.writeFileSync(checksumsPath, sumLines.join('\n') + '\n', 'utf8')

  return { releaseManifest, checksums: sumLines }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = packageRelease()
  console.log(JSON.stringify(out, null, 2))
}
