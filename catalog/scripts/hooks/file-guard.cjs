'use strict';
const path = require('node:path');
const { readStdinJson, writeOut, getWorkspaceRoot, loadAgkConfig } = require('./common.cjs');

const GENERIC_NAMES = new Set(['report.md', 'review.md', 'notes.md', 'summary.md', 'output.md', 'temp.md']);

function decide(input) {
  if (!input || typeof input !== 'object') return {};
  const root = getWorkspaceRoot(input);
  const cfg = loadAgkConfig(root);
  const args = input?.toolCall?.args || {};
  const target = args.TargetFile || args.AbsolutePath || args.file_path || args.path || '';
  if (!target) return {};

  const norm = String(target).replaceAll('\\', '/');
  const plansPrefix = (cfg.paths?.plans || 'plans').replace(/\/+$/, '');
  const isInPlans = norm.includes(`/${plansPrefix}/`) || norm.startsWith(`${plansPrefix}/`);
  if (!isInPlans) return {};

  const base = path.posix.basename(norm).toLowerCase();
  if (GENERIC_NAMES.has(base)) {
    const reason = `Generic filename '${base}' inside ${plansPrefix}/ violates naming convention; use descriptive kebab-case (e.g., YYMMDD-HHMM-scope-report.md).`;
    if (cfg.hooks?.strictFileNaming?.enabled) {
      return { decision: 'deny', reason };
    }
    return { decision: 'allow', reason };
  }
  return {};
}

module.exports = decide;
if (require.main === module) {
  writeOut(decide(readStdinJson()));
}
