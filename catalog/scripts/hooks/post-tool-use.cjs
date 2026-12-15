'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {
  readStdinJson,
  writeOut,
  getWorkspaceRoot,
  getStateFile,
  readJsonSafe,
  writeJsonAtomic,
  isPlanMarkdown
} = require('./common.cjs');

function inspectPlanLinks(planFilePath) {
  if (!fs.existsSync(planFilePath)) return [];
  const warnings = [];
  const text = fs.readFileSync(planFilePath, 'utf8');
  const dir = path.dirname(planFilePath);
  for (const m of text.matchAll(/\[([^\]]+)\]\(([^)#\s]+)\)/g)) {
    const label = m[1].trim();
    const href = m[2].trim();
    if (/^(?:phase-\d+|plan\.md)/i.test(label) || label === path.posix.basename(href)) {
      warnings.push(`Link text '${label}' should be human-readable instead of raw filename '${href}'.`);
    }
    if (!href.startsWith('http') && !fs.existsSync(path.resolve(dir, href))) {
      warnings.push(`Broken plan link target: '${href}'.`);
    }
  }
  return warnings;
}

function handle(input) {
  if (!input || typeof input !== 'object') return {};
  const args = input?.toolCall?.args || {};
  const targetPath = args.TargetFile || args.AbsolutePath || args.file_path || args.path || '';
  if (!targetPath || !isPlanMarkdown(targetPath)) return {};

  const root = getWorkspaceRoot(input);
  const absPlan = path.isAbsolute(targetPath) ? targetPath : path.resolve(root, targetPath);
  const warnings = inspectPlanLinks(absPlan);

  const convId = input.conversationId || 'default';
  const stateFile = getStateFile(root, input);
  const state = readJsonSafe(stateFile, {});
  state[convId] = {
    ...(state[convId] || {}),
    planTouched: true,
    lastPlanPath: absPlan,
    planReminderSent: false
  };
  try {
    writeJsonAtomic(stateFile, state);
  } catch {
    // Fail-open
  }

  if (warnings.length) {
    return {
      overwriteResult: `Plan check warnings for ${path.basename(absPlan)}:\n- ${warnings.join('\n- ')}`
    };
  }
  return {};
}

module.exports = handle;
module.exports.inspectPlanLinks = inspectPlanLinks;
if (require.main === module) {
  writeOut(handle(readStdinJson()));
}
