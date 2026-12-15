import fs from 'node:fs'
import path from 'node:path'
import { target } from './paths.mjs'
import { config } from './config.mjs'
import manifest from '../manifest.json' with { type: 'json' }

export const ALLOWED_COMMANDS = new Set([
  'init',
  'install',
  'update',
  'rollback',
  'uninstall',
  'repair',
  'verify',
  'doctor',
  'status',
  'skills',
  'agents',
  'hooks',
  'config',
  'plan',
  'dashboard',
  'test',
  'hook',
  'skill-exec',
  'benchmark'
])

const FORBIDDEN_META_KEYS = /^(prompt|rawprompt|response|rawresponse|sourcecode|env|apikey|api_key|token|password|secret|authorization|cookie|credential)$/i

export function redactText(text) {
  let s = String(text ?? '')
  s = s.replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[REDACTED_PRIVATE_KEY]')
  s = s.replace(/(api[_-]?key|token|secret|password)\s*[:=]\s*[^\s,;'"`]+/gi, '$1=[REDACTED]')
  s = s.replace(/\b(?:sk-[a-zA-Z0-9]{16,}|ghp_[a-zA-Z0-9]{16,}|AIza[0-9A-Za-z\-_]{20,}|xox[baprs]-[0-9A-Za-z-]{10,})\b/g, '[REDACTED_TOKEN]')
  s = s.replace(/[A-Za-z]:\\Users\\[^\\\s/]+/g, 'C:\\Users\\[REDACTED]')
  s = s.replace(/\/home\/[^/\s]+/g, '/home/[REDACTED]')
  return s
}

export function sanitizeMeta(meta = {}) {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return {}
  const clean = {}
  const allowedKeys = new Set(['profile', 'platform', 'scope', 'skillId', 'hookEvent', 'decision', 'exitCode', 'count', 'code'])
  for (const [k, v] of Object.entries(meta)) {
    if (FORBIDDEN_META_KEYS.test(k) || !allowedKeys.has(k)) continue
    if (typeof v === 'string') clean[k] = redactText(v).slice(0, 120)
    else if (typeof v === 'number' && Number.isFinite(v)) clean[k] = v
    else if (typeof v === 'boolean') clean[k] = v
  }
  return clean
}

export function isTelemetryEnabled(dir, env = process.env) {
  if (env.AGK_METRICS === '0') return false
  if (env.AGK_METRICS === '1') return true
  try {
    const cfg = config(path.resolve(dir), {}, env).value
    return Boolean(cfg.telemetry?.enabled)
  } catch {
    return false
  }
}

function getRetentionMs(dir, env = process.env) {
  try {
    const days = config(path.resolve(dir), {}, env).value.telemetry?.retentionDays
    return (Number.isFinite(days) && days >= 1 ? days : 14) * 86400000
  } catch {
    return 14 * 86400000
  }
}

export function recordEvent(dir, command, ok, ms, meta = {}, env = process.env) {
  if (!ALLOWED_COMMANDS.has(command) || !isTelemetryEnabled(dir, env)) return false
  const p = target(path.resolve(dir), '.agk/logs/events.jsonl')
  fs.mkdirSync(path.dirname(p), { recursive: true })
  if (fs.existsSync(p) && fs.statSync(p).size >= 10485760) {
    fs.renameSync(p, p + '.' + Date.now())
  }
  const retentionMs = getRetentionMs(dir, env)
  const cutoff = Date.now() - retentionMs
  for (const f of fs.readdirSync(path.dirname(p))) {
    if (/^events\.jsonl\.\d+$/.test(f) && Number(f.split('.').at(-1)) < cutoff) {
      fs.unlinkSync(target(path.dirname(p), f))
    }
  }
  const entry = {
    at: new Date().toISOString(),
    command,
    ok: !!ok,
    ms: Math.max(0, Math.round(Number(ms) || 0))
  }
  const cleanMeta = sanitizeMeta(meta)
  if (Object.keys(cleanMeta).length > 0) entry.meta = cleanMeta
  fs.appendFileSync(p, JSON.stringify(entry) + '\n', { mode: 0o600 })
  return true
}

export function readEvents(dir) {
  const p = target(path.resolve(dir), '.agk/logs/events.jsonl')
  if (!fs.existsSync(p)) return []
  const events = []
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue
    try {
      const parsed = JSON.parse(line)
      if (!ALLOWED_COMMANDS.has(parsed.command) || typeof parsed.ok !== 'boolean' || !Number.isFinite(parsed.ms)) continue
      events.push({
        at: typeof parsed.at === 'string' ? parsed.at : '',
        command: parsed.command,
        ok: parsed.ok,
        ms: Math.max(0, Math.round(parsed.ms)),
        ...(parsed.meta ? { meta: sanitizeMeta(parsed.meta) } : {})
      })
    } catch {}
  }
  return events
}

export function exportSafeMetrics(dir) {
  const events = readEvents(dir)
  const summary = {}
  for (const ev of events) {
    const cur = summary[ev.command] || { count: 0, failures: 0, durations: [] }
    cur.count++
    if (!ev.ok) cur.failures++
    cur.durations.push(ev.ms)
    summary[ev.command] = cur
  }
  const commands = Object.entries(summary).map(([command, s]) => {
    const sorted = s.durations.slice().sort((a, b) => a - b)
    return {
      command,
      count: s.count,
      failures: s.failures,
      p50Ms: sorted[Math.ceil(sorted.length * 0.5) - 1] ?? null,
      p95Ms: sorted[Math.ceil(sorted.length * 0.95) - 1] ?? null
    }
  })
  return {
    product: manifest.displayName,
    version: manifest.version,
    exportedAt: new Date().toISOString(),
    totalEvents: events.length,
    commands,
    events
  }
}

export function clearMetrics(dir) {
  const logsDir = target(path.resolve(dir), '.agk/logs')
  let removed = 0
  if (fs.existsSync(logsDir)) {
    for (const f of fs.readdirSync(logsDir)) {
      if (f === 'events.jsonl' || /^events\.jsonl\.\d+$/.test(f)) {
        fs.unlinkSync(path.join(logsDir, f))
        removed++
      }
    }
  }
  return { ok: true, removed }
}
