import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { parse } from 'yaml'
import { target } from './paths.mjs'
import { redactText } from './events.mjs'
import profiles from '../catalog/profiles.json' with { type: 'json' }

const defaultCatalogDir = path.resolve(import.meta.dirname, '../catalog')

export const ANTIGRAVITY_LIMITS = {
  customizationBudgetTokens: 20000,
  rulesBudgetTokens: 20000,
  maxSingleFileBytes: 24000,
  tokenEstimationMethod: 'ceil(chars / 4)',
  tokenEstimationErrorMargin: '±15% heuristic estimate vs BPE tokenizer; live API tokens reported N/A offline'
}

export function estimateTokensFromChars(chars) {
  return Math.ceil(Math.max(0, Number(chars) || 0) / 4)
}

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((w) => w.length >= 2)
}

function parseFrontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
  if (!m) return { attrs: {}, body: text }
  try {
    return { attrs: parse(m[1]) || {}, body: text.slice(m[0].length) }
  } catch {
    return { attrs: {}, body: text.slice(m[0].length) }
  }
}

function computeCatalogDigest(catalogDir) {
  const hash = createHash('sha256')
  const skillsRoot = path.join(catalogDir, 'skills')
  const skillIds = fs.readdirSync(skillsRoot).filter((d) => d.startsWith('agk-')).sort()
  for (const id of skillIds) {
    const sm = path.join(skillsRoot, id, 'SKILL.md')
    if (fs.existsSync(sm)) {
      const st = fs.statSync(sm)
      hash.update(`${id}:${st.size}:${Math.trunc(st.mtimeMs)};`)
    }
  }
  const rulesRoot = path.join(catalogDir, 'rules')
  if (fs.existsSync(rulesRoot)) {
    for (const f of fs.readdirSync(rulesRoot).sort()) {
      const st = fs.statSync(path.join(rulesRoot, f))
      hash.update(`rule:${f}:${st.size}:${Math.trunc(st.mtimeMs)};`)
    }
  }
  return hash.digest('hex')
}

export function buildSkillIndex({ catalogDir = defaultCatalogDir, workspace = null, useCache = true } = {}) {
  const t0 = performance.now()
  const digest = computeCatalogDigest(catalogDir)
  const cachePath = workspace ? target(path.resolve(workspace), '.agk/cache/skill-index.json') : null

  if (useCache && cachePath && fs.existsSync(cachePath)) {
    try {
      const cached = JSON.parse(fs.readFileSync(cachePath, 'utf8'))
      if (cached.catalogDigest === digest && Array.isArray(cached.skills)) {
        return {
          ...cached,
          cacheHit: true,
          loadLatencyMs: Number((performance.now() - t0).toFixed(3))
        }
      }
    } catch {}
  }

  const skillsRoot = path.join(catalogDir, 'skills')
  const skillIds = fs.readdirSync(skillsRoot)
    .filter((d) => d.startsWith('agk-') && fs.existsSync(path.join(skillsRoot, d, 'SKILL.md')))
    .sort()

  const skillEntries = []
  for (const id of skillIds) {
    const skillDir = path.join(skillsRoot, id)
    const raw = fs.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8')
    const { attrs, body } = parseFrontmatter(raw)
    const desc = String(attrs.description || '').split('Examples:')[0].trim().slice(0, 300)
    const stubText = `${id}: ${desc}`
    const refsDir = path.join(skillDir, 'references')
    const refs = fs.existsSync(refsDir)
      ? fs.readdirSync(refsDir, { recursive: true })
          .filter((r) => !r.includes('__pycache__') && /\.(md|txt|json)$/i.test(r))
          .map((r) => {
            const rp = path.join(refsDir, r)
            return fs.statSync(rp).isFile()
              ? { rel: `references/${r.replaceAll('\\', '/')}`, bytes: fs.statSync(rp).size }
              : null
          })
          .filter(Boolean)
      : []

    const tags = Array.isArray(attrs.keywords)
      ? attrs.keywords.map((k) => String(k).toLowerCase())
      : []

    skillEntries.push({
      id,
      name: String(attrs.name || id),
      category: String(attrs.category || 'general'),
      description: desc,
      tags,
      stubBytes: Buffer.byteLength(stubText, 'utf8'),
      stubChars: stubText.length,
      stubEstimatedTokens: estimateTokensFromChars(stubText.length),
      fullBytes: Buffer.byteLength(raw, 'utf8'),
      fullChars: raw.length,
      fullEstimatedTokens: estimateTokensFromChars(raw.length),
      bodyBytes: Buffer.byteLength(body, 'utf8'),
      refs,
      refsTotalBytes: refs.reduce((s, r) => s + r.bytes, 0),
      safetyCritical: /privacy|security|rule/i.test(id + ' ' + desc)
    })
  }

  const rulesRoot = path.join(catalogDir, 'rules')
  const ruleEntries = []
  if (fs.existsSync(rulesRoot)) {
    for (const f of fs.readdirSync(rulesRoot).filter((x) => x.endsWith('.md')).sort()) {
      const raw = fs.readFileSync(path.join(rulesRoot, f), 'utf8')
      const { attrs } = parseFrontmatter(raw)
      const trigger = attrs.trigger || (f === 'agk-overview.md' ? 'always_on' : 'model_decision')
      ruleEntries.push({
        id: path.basename(f, '.md'),
        trigger,
        bytes: Buffer.byteLength(raw, 'utf8'),
        chars: raw.length,
        estimatedTokens: estimateTokensFromChars(raw.length),
        safetyCritical: true
      })
    }
  }

  const agentsRoot = path.join(catalogDir, 'agents')
  const agentEntries = []
  if (fs.existsSync(agentsRoot)) {
    for (const f of fs.readdirSync(agentsRoot).filter((x) => x.endsWith('.md')).sort()) {
      const raw = fs.readFileSync(path.join(agentsRoot, f), 'utf8')
      const { attrs } = parseFrontmatter(raw)
      const stub = `${path.basename(f, '.md')}: ${String(attrs.description || '').slice(0, 200)}`
      agentEntries.push({
        id: path.basename(f, '.md'),
        stubBytes: Buffer.byteLength(stub, 'utf8'),
        stubChars: stub.length,
        fullBytes: Buffer.byteLength(raw, 'utf8'),
        fullChars: raw.length
      })
    }
  }

  const indexData = {
    schemaVersion: 1,
    catalogDigest: digest,
    generatedAt: new Date().toISOString(),
    skills: skillEntries,
    rules: ruleEntries,
    agents: agentEntries
  }

  if (useCache && cachePath) {
    fs.mkdirSync(path.dirname(cachePath), { recursive: true })
    const tmp = `${cachePath}.${process.pid}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(indexData, null, 2), 'utf8')
    fs.renameSync(tmp, cachePath)
  }

  return {
    ...indexData,
    cacheHit: false,
    loadLatencyMs: Number((performance.now() - t0).toFixed(3))
  }
}

const CORE_DOMAIN_AFFINITY = {
  'agk-cook': ['implement', 'build', 'create', 'backend', 'frontend', 'database', 'schema', 'api', 'react', 'nextjs', 'tailwind', 'shadcn', 'ui', 'component', 'refactor', 'feature', 'pipeline', 'endpoint', 'auth', 'nestjs', 'postgresql'],
  'agk-debug': ['debug', 'fix', 'error', 'failing', 'trace', 'stack', 'leak', 'lint', 'troubleshoot', 'devtools', 'console', 'bug'],
  'agk-plan': ['plan', 'architect', 'roadmap', 'phase', 'bootstrap', 'design', 'orchestrate', 'team', 'strategy'],
  'agk-code-review': ['review', 'audit', 'security', 'owasp', 'secrets', 'regression', 'quality', 'optimize', 'performance', 'accessibility', 'guidelines', 'token', 'context'],
  'agk-test': ['test', 'unit', 'integration', 'e2e', 'playwright', 'coverage', 'scenario', 'verify', 'qa', 'ship', 'merge'],
  'agk-scout': ['scout', 'search', 'discover', 'docs', 'documentation', 'reference', 'llms', 'mintlify', 'repomix', 'snapshot', 'branch', 'worktree', 'watzup', 'analyze', 'summarize']
}

export function routeSkills(prompt, index, { profile = 'full', maxSkills = 2, expectedSkillId = null } = {}) {
  const promptLower = String(prompt || '').toLowerCase()
  const promptTokens = new Set(tokenize(promptLower))
  const prof = profiles[profile] || profiles.full
  const allowedSet = prof.skills === '*' ? null : new Set(prof.skills)

  const candidates = index.skills.filter((s) => !allowedSet || allowedSet.has(s.id))
  const scored = candidates.map((s) => {
    let score = 0
    const slugWord = s.id.replace(/^agk-/, '')
    if (promptLower.includes(s.id) || promptLower.includes(slugWord.replaceAll('-', ' '))) score += 100
    for (const part of slugWord.split('-')) {
      if (part.length >= 2 && promptTokens.has(part)) score += 28
    }
    // Compound requests can match a workflow better than a single verb.
    const matches = new Set(s.tags.filter(tag => tag.includes(' ')
      ? promptLower.includes(tag) : promptTokens.has(tag)))
    score += matches.size * 18
    if (matches.size >= 4) score += 48
    for (const dw of tokenize(s.description)) {
      if (promptTokens.has(dw)) score += 6
    }
    if (candidates.length <= 15) {
      for (const intentWord of CORE_DOMAIN_AFFINITY[s.id] || []) {
        if (promptTokens.has(intentWord)) score += 12
      }
    }
    return { skill: s, score }
  })

  scored.sort((a, b) => (b.score - a.score) || a.skill.id.localeCompare(b.skill.id))
  const routed = scored.slice(0, maxSkills).map((x) => x.skill)

  // Deduplicate shared references cleanly
  const seenRefs = new Set()
  const selectiveRefs = []
  for (const sk of routed) {
    for (const r of sk.refs.slice(0, 1)) {
      const refKey = path.basename(r.rel)
      if (!seenRefs.has(refKey)) {
        seenRefs.add(refKey)
        selectiveRefs.push({ skillId: sk.id, ...r })
      }
    }
  }

  const routedIds = routed.map((s) => s.id)
  const hit = expectedSkillId ? routedIds.includes(expectedSkillId) : routed.length > 0

  return {
    profile,
    hit,
    routedIds,
    routed,
    selectiveRefs,
    candidateCount: candidates.length
  }
}

export function evaluateContextBudget({ index, profile = 'core', prompt = '', expectedSkillId = null, maxSkills = 2 }) {
  const baselineSkillChars = index.skills.reduce((s, k) => s + k.fullChars, 0)
  const baselineRuleChars = index.rules.reduce((s, r) => s + r.chars, 0)
  const baselineAgentChars = index.agents.reduce((s, a) => s + a.fullChars, 0)
  const baselineChars = baselineSkillChars + baselineRuleChars + baselineAgentChars
  const baselineBytes = index.skills.reduce((s, k) => s + k.fullBytes, 0) +
    index.rules.reduce((s, r) => s + r.bytes, 0) +
    index.agents.reduce((s, a) => s + a.fullBytes, 0)

  const routing = routeSkills(prompt, index, { profile, maxSkills, expectedSkillId })
  const prof = profiles[profile] || profiles.core
  const activeSet = prof.skills === '*' ? null : new Set(prof.skills)

  const activeStubs = index.skills.filter((s) => !activeSet || activeSet.has(s.id))
  const stubChars = activeStubs.reduce((s, k) => s + k.stubChars, 0)
  const stubBytes = activeStubs.reduce((s, k) => s + k.stubBytes, 0)

  const alwaysOnRules = index.rules.filter((r) => r.trigger === 'always_on' || r.safetyCritical)
  const alwaysOnChars = alwaysOnRules.filter((r) => r.trigger === 'always_on').reduce((s, r) => s + r.chars, 0)
  const alwaysOnBytes = alwaysOnRules.filter((r) => r.trigger === 'always_on').reduce((s, r) => s + r.bytes, 0)

  const routedBodyChars = routing.routed.reduce((s, r) => s + r.fullChars, 0)
  const routedBodyBytes = routing.routed.reduce((s, r) => s + r.fullBytes, 0)

  const agentStubChars = index.agents.reduce((s, a) => s + a.stubChars, 0)
  const agentStubBytes = index.agents.reduce((s, a) => s + a.stubBytes, 0)

  const optimizedChars = stubChars + alwaysOnChars + routedBodyChars + agentStubChars
  const optimizedBytes = stubBytes + alwaysOnBytes + routedBodyBytes + agentStubBytes

  const baselineEstTokens = estimateTokensFromChars(baselineChars)
  const optimizedEstTokens = estimateTokensFromChars(optimizedChars)
  const reductionPct = baselineEstTokens > 0
    ? Number((((baselineEstTokens - optimizedEstTokens) / baselineEstTokens) * 100).toFixed(2))
    : 0

  return {
    profile,
    activeSkillCount: activeStubs.length,
    routedIds: routing.routedIds,
    routedHit: routing.hit,
    safetyRulesPreserved: alwaysOnRules.some((r) => r.id === 'agk-overview'),
    baseline: {
      bytes: baselineBytes,
      chars: baselineChars,
      estimatedTokens: baselineEstTokens
    },
    optimized: {
      bytes: optimizedBytes,
      chars: optimizedChars,
      stubEstimatedTokens: estimateTokensFromChars(stubChars + alwaysOnChars + agentStubChars),
      estimatedTokens: optimizedEstTokens
    },
    reductionPct,
    withinCustomizationBudget: estimateTokensFromChars(stubChars + agentStubChars) <= ANTIGRAVITY_LIMITS.customizationBudgetTokens,
    withinRulesBudget: estimateTokensFromChars(alwaysOnChars) <= ANTIGRAVITY_LIMITS.rulesBudgetTokens
  }
}

export function summarizeLogs(lines = [], maxEntries = 20) {
  const cleaned = lines
    .filter((l) => typeof l === 'string' && l.trim().length > 0)
    .map((l) => redactText(l.trim()))

  const errors = cleaned.filter((l) => /\b(error|fail|exception|fatal|denied|blocked)\b/i.test(l))
  const warnings = cleaned.filter((l) => /\b(warn|warning|retry|deprecated)\b/i.test(l))
  return {
    totalLines: cleaned.length,
    errorCount: errors.length,
    warningCount: warnings.length,
    recentErrors: errors.slice(-5),
    tail: cleaned.slice(-maxEntries)
  }
}
