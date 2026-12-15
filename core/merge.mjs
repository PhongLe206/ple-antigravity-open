function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v)
}

function eq(a, b) {
  return JSON.stringify(a) === JSON.stringify(b)
}

function redactIfSensitive(key, value) {
  if (/key|token|secret|password/i.test(key)) return '[REDACTED]'
  return value
}

export function threeWayMerge(base = {}, local = {}, incoming = {}, prefix = '') {
  const keys = new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(incoming)])
  const merged = {}
  const conflicts = []

  for (const k of keys) {
    const fullKey = prefix ? `${prefix}.${k}` : k
    const b = base[k]
    const l = local[k]
    const n = incoming[k]

    if (k === 'privacyBlock' && (l === false || n === false)) {
      conflicts.push({ key: fullKey, reason: 'privacyBlock cannot be disabled', local: l, incoming: n })
      merged[k] = true
      continue
    }

    if (isPlainObject(b) && isPlainObject(l) && isPlainObject(n)) {
      const sub = threeWayMerge(b, l, n, fullKey)
      merged[k] = sub.merged
      conflicts.push(...sub.conflicts)
      continue
    }

    const lChanged = !eq(l, b)
    const nChanged = !eq(n, b)

    if (!lChanged && nChanged) {
      if (n !== undefined) merged[k] = n
    } else if (lChanged && !nChanged) {
      if (l !== undefined) merged[k] = l
    } else if (eq(l, n)) {
      if (l !== undefined) merged[k] = l
    } else {
      conflicts.push({
        key: fullKey,
        base: redactIfSensitive(k, b),
        local: redactIfSensitive(k, l),
        incoming: redactIfSensitive(k, n)
      })
      if (l !== undefined) merged[k] = l
    }
  }

  return { merged, conflicts }
}
