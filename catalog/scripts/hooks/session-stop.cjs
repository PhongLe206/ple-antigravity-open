'use strict';
const path = require('node:path');
const {
  readStdinJson,
  writeOut,
  getWorkspaceRoot,
  loadAgkConfig,
  gitSafe,
  resolveActivePlan,
  readJsonSafe,
  writeJsonAtomic
} = require('./common.cjs');

function handle(input) {
  if (!input || typeof input !== 'object') return {};
  const root = getWorkspaceRoot(input);
  const cfg = loadAgkConfig(root);
  const convId = input.conversationId || 'default';
  const sessionsFile = path.join(root, '.agk', 'state', 'sessions.json');
  const sessions = readJsonSafe(sessionsFile, {});
  const existing = sessions[convId] || {};

  // Do not duplicate identical Stop writes when continuationActive or stopped repeatedly
  if (existing.lastStopReason === (input.terminationReason || 'NO_TOOL_CALL') && existing.continuationActive === Boolean(input.continuationActive)) {
    return {};
  }

  const branch = gitSafe(['branch', '--show-current'], root) || 'none';
  const activePlan = resolveActivePlan(root, cfg);
  const relPlan = activePlan ? path.relative(root, activePlan).replaceAll('\\', '/') : null;

  sessions[convId] = {
    ...existing,
    conversationId: convId,
    stoppedAt: new Date().toISOString(),
    lastStopReason: input.terminationReason || 'NO_TOOL_CALL',
    continuationActive: Boolean(input.continuationActive),
    branch,
    profile: cfg.profile || 'core',
    activePlan: relPlan,
    summary: `branch=${branch}, plan=${relPlan || 'none'}, reason=${input.terminationReason || 'NO_TOOL_CALL'}`
  };

  try {
    writeJsonAtomic(sessionsFile, sessions);
  } catch {
    // Fail-open
  }
  return {};
}

module.exports = handle;
if (require.main === module) {
  writeOut(handle(readStdinJson()));
}
