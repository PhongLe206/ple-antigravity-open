import fs from 'node:fs'
import path from 'node:path'
import { parse, stringify } from 'yaml'
import { target } from './paths.mjs'
import { config } from './config.mjs'
import { AgkError } from './errors.mjs'

function slugify(s) {
  return String(s || 'phase')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'phase'
}

function resolvePlansRoot(workspace, isGlobal = false) {
  const ws = path.resolve(workspace)
  if (isGlobal) {
    const home = process.env.HOME || process.env.USERPROFILE || ws
    return path.join(home, '.agk', 'plans')
  }
  const cfg = config(ws).value
  return target(ws, cfg.paths?.plans || 'plans')
}

function setActivePlanState(workspace, planDir) {
  const statePath = target(path.resolve(workspace), '.agk/state/active-plan.json')
  fs.mkdirSync(path.dirname(statePath), { recursive: true })
  fs.writeFileSync(statePath, JSON.stringify({ planDir, updatedAt: new Date().toISOString() }, null, 2))
}

function parseFrontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
  if (!m) return { attrs: {}, body: text }
  return { attrs: parse(m[1]) || {}, body: text.slice(m[0].length) }
}

function writeFrontmatter(attrs, body) {
  return '---\n' + stringify(attrs, { lineWidth: 0 }) + '---\n' + body
}

function phaseTableLabel(status) {
  if (status === 'completed') return 'Completed'
  if (status === 'in-progress') return 'In Progress'
  return 'Pending'
}

function syncPlanIndex(planDir) {
  const planFile = path.join(planDir, 'plan.md')
  if (!fs.existsSync(planFile)) throw new AgkError('Missing plan.md in ' + planDir, 2)
  const phaseFiles = fs.readdirSync(planDir)
    .filter((f) => /^phase-\d+.*\.md$/.test(f))
    .sort()

  const rows = []
  const statuses = []
  for (const pf of phaseFiles) {
    const raw = fs.readFileSync(path.join(planDir, pf), 'utf8')
    const { attrs } = parseFrontmatter(raw)
    const num = Number.isFinite(Number(attrs.phase)) ? Number(attrs.phase) : Number.parseInt(pf.match(/^phase-(\d+)/)?.[1] || '0', 10)
    const title = String(attrs.title || pf.replace(/\.md$/, ''))
    const status = ['pending', 'in-progress', 'completed'].includes(attrs.status) ? attrs.status : 'pending'
    statuses.push(status)
    rows.push(`| ${num} | [${title}](./${pf}) | ${phaseTableLabel(status)} |`)
  }

  let planStatusValue = 'pending'
  if (statuses.length > 0 && statuses.every((s) => s === 'completed')) planStatusValue = 'completed'
  else if (statuses.some((s) => s === 'in-progress' || s === 'completed')) planStatusValue = 'in-progress'

  const rawPlan = fs.readFileSync(planFile, 'utf8')
  const { attrs, body } = parseFrontmatter(rawPlan)
  attrs.status = planStatusValue

  const tableHeader = '| Phase | Name | Status |\n|---|---|---|'
  const newSection = `## Phases\n\n${tableHeader}\n${rows.join('\n')}`
  let nextBody = body
  if (/## Phases[\s\S]*?(?=\n## |\s*$)/.test(nextBody)) {
    nextBody = nextBody.replace(/## Phases[\s\S]*?(?=\n## |\s*$)/, newSection + '\n')
  } else {
    nextBody = nextBody.trimEnd() + '\n\n' + newSection + '\n'
  }
  fs.writeFileSync(planFile, writeFrontmatter(attrs, nextBody), 'utf8')
  return { planStatus: planStatusValue, phases: phaseFiles.length }
}

export function createPlan({ workspace, title, phases = ['Research', 'Implement', 'Verify'], dir, priority = 'P2', isGlobal = false }) {
  if (!title) throw new AgkError('Plan title is required (--title)', 2)
  const rootDir = resolvePlansRoot(workspace, isGlobal)
  fs.mkdirSync(rootDir, { recursive: true })

  let planDir
  if (dir) {
    planDir = path.isAbsolute(dir) ? path.resolve(dir) : path.resolve(workspace, dir)
    if (!planDir.startsWith(path.resolve(workspace)) && !isGlobal) {
      throw new AgkError('Plan directory escapes workspace', 2)
    }
  } else {
    const stamp = new Date().toISOString().slice(2, 10).replaceAll('-', '') + '-' +
      new Date().toISOString().slice(11, 16).replace(':', '')
    planDir = path.join(rootDir, `${stamp}-${slugify(title)}`)
  }

  if (fs.existsSync(path.join(planDir, 'plan.md'))) {
    throw new AgkError('Plan already exists at ' + planDir, 4)
  }
  fs.mkdirSync(planDir, { recursive: true })
  fs.mkdirSync(path.join(planDir, 'reports'), { recursive: true })

  const phaseList = Array.isArray(phases) ? phases : String(phases).split(',').map((s) => s.trim()).filter(Boolean)
  const createdFiles = ['plan.md']

  const planFront = {
    title,
    status: 'pending',
    priority,
    blockedBy: [],
    blocks: [],
    created: new Date().toISOString().slice(0, 10)
  }
  const planBody = `\n# ${title}\n\n## Overview\n\nImplementation plan for ${title}.\n\n## Phases\n\n| Phase | Name | Status |\n|---|---|---|\n`
  fs.writeFileSync(path.join(planDir, 'plan.md'), writeFrontmatter(planFront, planBody), 'utf8')

  phaseList.forEach((name, idx) => {
    const n = idx + 1
    const nn = String(n).padStart(2, '0')
    const fname = `phase-${nn}-${slugify(name)}.md`
    createdFiles.push(fname)
    const pfFront = { phase: n, title: name, status: 'pending', priority, dependencies: n > 1 ? [n - 1] : [] }
    const pfBody = `\n# Phase ${n}: ${name}\n\n## Overview\n\nScope and deliverables for ${name}.\n\n## Implementation Steps\n\n1. Define tasks and verify contracts.\n\n## Success Criteria\n\n- [ ] Complete ${name} verification\n`
    fs.writeFileSync(path.join(planDir, fname), writeFrontmatter(pfFront, pfBody), 'utf8')
  })

  syncPlanIndex(planDir)
  if (!isGlobal) setActivePlanState(workspace, planDir)

  return { ok: true, planDir, files: createdFiles }
}

function inspectSinglePlan(planFile) {
  const raw = fs.readFileSync(planFile, 'utf8')
  const { attrs } = parseFrontmatter(raw)
  const dir = path.dirname(planFile)
  const phaseFiles = fs.readdirSync(dir).filter((f) => /^phase-\d+.*\.md$/.test(f)).sort()
  let doneBoxes = 0
  let totalBoxes = 0
  const phases = phaseFiles.map((f) => {
    const pRaw = fs.readFileSync(path.join(dir, f), 'utf8')
    const { attrs: pa, body: pb } = parseFrontmatter(pRaw)
    const checked = (pb.match(/^- \[x\]/gim) || []).length
    const unchecked = (pb.match(/^- \[ \]/gim) || []).length
    doneBoxes += checked
    totalBoxes += checked + unchecked
    return {
      file: f,
      phase: pa.phase,
      title: pa.title,
      status: pa.status || 'pending',
      checked,
      totalCheckboxes: checked + unchecked
    }
  })
  return {
    planFile,
    dir,
    title: attrs.title || path.basename(dir),
    status: attrs.status || 'pending',
    priority: attrs.priority || 'P2',
    blockedBy: attrs.blockedBy || [],
    blocks: attrs.blocks || [],
    phases,
    checkboxProgress: totalBoxes ? Math.round((doneBoxes / totalBoxes) * 100) : 0
  }
}

export function planStatus({ workspace, planPath } = {}) {
  if (planPath) {
    const abs = path.isAbsolute(planPath) ? planPath : path.resolve(workspace, planPath)
    const targetFile = abs.endsWith('.md') ? abs : path.join(abs, 'plan.md')
    if (!fs.existsSync(targetFile)) throw new AgkError('Plan not found: ' + targetFile, 2)
    return { ok: true, plan: inspectSinglePlan(targetFile) }
  }
  const plansRoot = resolvePlansRoot(workspace, false)
  if (!fs.existsSync(plansRoot)) return { ok: true, plans: [] }
  const plans = []
  for (const d of fs.readdirSync(plansRoot, { withFileTypes: true })) {
    if (!d.isDirectory()) continue
    const pf = path.join(plansRoot, d.name, 'plan.md')
    if (fs.existsSync(pf)) plans.push(inspectSinglePlan(pf))
  }
  return { ok: true, plans }
}

function locatePhaseFile(planDir, phaseId) {
  const num = Number.parseInt(String(phaseId), 10)
  if (!Number.isFinite(num) || num < 1) throw new AgkError('Invalid phase ID: ' + phaseId, 2)
  const nn = String(num).padStart(2, '0')
  const match = fs.readdirSync(planDir).find((f) => f.startsWith(`phase-${nn}-`) && f.endsWith('.md'))
  if (!match) throw new AgkError(`Phase ${num} not found in ${planDir}`, 2)
  return path.join(planDir, match)
}

export function updatePhaseStatus({ workspace, dir, phaseId, status }) {
  const planDir = dir ? (path.isAbsolute(dir) ? dir : path.resolve(workspace, dir)) : resolveActiveDir(workspace)
  const phaseFile = locatePhaseFile(planDir, phaseId)
  const raw = fs.readFileSync(phaseFile, 'utf8')
  const { attrs, body } = parseFrontmatter(raw)
  attrs.status = status
  const updatedBody = status === 'completed'
    ? body.replace(/^- \[ \]/gm, '- [x]')
    : (status === 'pending' ? body.replace(/^- \[x\]/gim, '- [ ]') : body)
  fs.writeFileSync(phaseFile, writeFrontmatter(attrs, updatedBody), 'utf8')
  const summary = syncPlanIndex(planDir)
  setActivePlanState(workspace, planDir)
  return { ok: true, planDir, phaseFile: path.basename(phaseFile), status, ...summary }
}

export function addPhase({ workspace, dir, title, priority = 'P2' }) {
  if (!title) throw new AgkError('Phase title is required (--title)', 2)
  const planDir = dir ? (path.isAbsolute(dir) ? dir : path.resolve(workspace, dir)) : resolveActiveDir(workspace)
  if (!fs.existsSync(path.join(planDir, 'plan.md'))) throw new AgkError('Missing plan.md in ' + planDir, 2)

  const existing = fs.readdirSync(planDir).filter((f) => /^phase-\d+.*\.md$/.test(f))
  const maxNum = existing.reduce((mx, f) => Math.max(mx, Number.parseInt(f.match(/^phase-(\d+)/)?.[1] || '0', 10)), 0)
  const n = maxNum + 1
  const nn = String(n).padStart(2, '0')
  const fname = `phase-${nn}-${slugify(title)}.md`
  const pfFront = { phase: n, title, status: 'pending', priority, dependencies: maxNum > 0 ? [maxNum] : [] }
  const pfBody = `\n# Phase ${n}: ${title}\n\n## Overview\n\nScope and deliverables for ${title}.\n\n## Implementation Steps\n\n1. Define implementation steps.\n\n## Success Criteria\n\n- [ ] Verify ${title}\n`
  fs.writeFileSync(path.join(planDir, fname), writeFrontmatter(pfFront, pfBody), 'utf8')
  const summary = syncPlanIndex(planDir)
  return { ok: true, planDir, added: fname, phase: n, ...summary }
}

function resolveActiveDir(workspace) {
  const statePath = target(path.resolve(workspace), '.agk/state/active-plan.json')
  if (fs.existsSync(statePath)) {
    const parsed = JSON.parse(fs.readFileSync(statePath, 'utf8'))
    if (parsed.planDir && fs.existsSync(path.join(parsed.planDir, 'plan.md'))) return parsed.planDir
  }
  throw new AgkError('Specify --dir <plan-dir> or create/activate a plan first', 2)
}
