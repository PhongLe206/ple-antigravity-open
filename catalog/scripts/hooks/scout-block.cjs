'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { readStdinJson, writeOut, getWorkspaceRoot } = require('./common.cjs');

const DEFAULT_IGNORES = ['node_modules', '.venv', 'venv', '__pycache__', '.git', 'dist', 'build', '.runtime', '.pytest_cache'];
const ALLOWED_BUILD_CMD_RE = /\b(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?(?:build|test|ci|lint)|pytest|cargo\s+(?:build|test)\b/i;

function loadIgnoreSegments(root) {
  const set = new Set(DEFAULT_IGNORES);
  const igFile = path.join(root, '.agk', 'ignore');
  if (!fs.existsSync(igFile)) return set;
  try {
    for (const raw of fs.readFileSync(igFile, 'utf8').split(/\r?\n/)) {
      const line = raw.split('#')[0].trim().replace(/\/+$/, '');
      if (line && !line.startsWith('!')) set.add(line.replace(/^\.\//, ''));
    }
  } catch {
    // Keep defaults
  }
  return set;
}

function normalizePath(p) {
  return String(p || '').replaceAll('\\', '/').replace(/^[A-Za-z]:\//, '').replace(/^\.\//, '');
}

function decide(input) {
  if (!input || typeof input !== 'object') return {};
  const root = getWorkspaceRoot(input);
  const ignores = loadIgnoreSegments(root);
  const toolName = String(input?.toolCall?.name || '').toLowerCase();
  const args = input?.toolCall?.args || {};

  if (toolName === 'run_command') {
    const cmd = String(args.CommandLine || args.command || '');
    if (ALLOWED_BUILD_CMD_RE.test(cmd)) return {};
    for (const seg of ignores) {
      const re = new RegExp(`(?:^|[\\s/\\\\"'])${seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[\\s/\\\\"'])`, 'i');
      if (re.test(cmd)) {
        return { decision: 'deny', reason: `Scout block: command targets ignored directory '${seg}'` };
      }
    }
    return {};
  }

  const candidate = args.AbsolutePath || args.SearchPath || args.SearchDirectory || args.DirectoryPath || args.TargetFile || args.path || '';
  if (!candidate) return {};
  const rel = normalizePath(path.isAbsolute(candidate) ? path.relative(root, candidate) : candidate);
  const parts = rel.split('/').filter(Boolean);
  for (const part of parts) {
    if (ignores.has(part)) {
      return { decision: 'deny', reason: `Scout block: '${part}' is excluded in .agk/ignore to save context budget` };
    }
  }
  return {};
}

module.exports = decide;
if (require.main === module) {
  writeOut(decide(readStdinJson()));
}
