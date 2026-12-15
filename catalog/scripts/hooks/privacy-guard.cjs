'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { readStdinJson, writeOut } = require('./common.cjs');

const SENSITIVE_SEGMENT_RE = /^(?:\.env(?:\..*)?|\.git|\.ssh|node_modules|\.venv|\.credentials\.json|.*\.(?:pem|key|pfx))$/i;
const SHELL_SECRET_RE = /(?:^|[\s;|&`"'])(?:\.env(?!\.example\b)(?:\.[a-z0-9_.-]+)?|\.ssh\/|\.credentials\.json|[a-z0-9_.-]+\.(?:pem|key|pfx))(?:$|[\s;|&`"'])/i;

function isSensitiveSegment(seg) {
  return SENSITIVE_SEGMENT_RE.test(seg) && seg !== '.env.example';
}

function isInsideSafeRoot(resolvedPath, roots) {
  for (const r of roots) {
    let base;
    try {
      base = fs.realpathSync(r);
    } catch {
      continue;
    }
    const rel = path.relative(base, resolvedPath);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || rel.includes(':')) continue;
    let cur = base;
    let escaped = false;
    for (const part of rel.split(path.sep)) {
      cur = path.join(cur, part);
      if (fs.lstatSync(cur, { throwIfNoEntry: false })?.isSymbolicLink()) {
        escaped = true;
        break;
      }
    }
    if (!escaped) return true;
  }
  return false;
}

function decide(input) {
  const deny = { decision: 'deny', reason: 'Protected or unverifiable file path' };
  if (!input || typeof input !== 'object') return deny;

  const toolName = String(input?.toolCall?.name || '').toLowerCase();
  const a = input?.toolCall?.args || {};

  if (toolName === 'run_command') {
    const cmd = String(a.CommandLine || a.command || '');
    if (SHELL_SECRET_RE.test(cmd)) {
      return { decision: 'deny', reason: 'Command targets protected secret or credential path' };
    }
    return {};
  }

  const file = a?.AbsolutePath ?? a?.TargetFile ?? a?.file_path ?? a?.path;
  if (typeof file !== 'string' || !file || !input.cwd) return deny;

  const p = path.resolve(input.cwd, file);
  if (p.split(/[\\/]/).some(isSensitiveSegment)) return deny;

  const roots = Array.isArray(input.workspacePaths) && input.workspacePaths.length ? input.workspacePaths : [input.cwd];
  return isInsideSafeRoot(p, roots) ? {} : deny;
}

module.exports = decide;
if (require.main === module) {
  try {
    writeOut(decide(readStdinJson()));
  } catch {
    writeOut({ decision: 'deny', reason: 'Invalid policy input' });
  }
}
