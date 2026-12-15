'use strict';
const fs = require('node:fs');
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

function detectProjectType(root) {
  if (fs.existsSync(path.join(root, 'package.json'))) return 'node';
  if (fs.existsSync(path.join(root, 'pyproject.toml')) || fs.existsSync(path.join(root, 'requirements.txt'))) return 'python';
  if (fs.existsSync(path.join(root, 'Cargo.toml'))) return 'rust';
  if (fs.existsSync(path.join(root, 'go.mod'))) return 'go';
  return 'generic';
}

function handle(input) {
  if (!input || typeof input !== 'object') return {};
  const root = getWorkspaceRoot(input);
  const cfg = loadAgkConfig(root);
  if (cfg.hooks?.enabled === false) return {};

  const branch = gitSafe(['branch', '--show-current'], root) || 'none';
  const projectType = detectProjectType(root);
  const activePlan = resolveActivePlan(root, cfg);
  const naming = new Date().toISOString().slice(2, 10).replaceAll('-', '') + '-' +
    new Date().toISOString().slice(11, 16).replace(':', '');

  const convId = input.conversationId || 'default';
  const sessionsFile = path.join(root, '.agk', 'state', 'sessions.json');
  const sessions = readJsonSafe(sessionsFile, {});
  const previous = sessions[convId] || null;
  if (!sessions[convId]) {
    sessions[convId] = {
      conversationId: convId,
      startedAt: new Date().toISOString(),
      projectType,
      branch,
      profile: cfg.profile || 'core',
      activePlan: activePlan ? path.relative(root, activePlan).replaceAll('\\', '/') : null
    };
    try {
      writeJsonAtomic(sessionsFile, sessions);
    } catch {
      // Fail-open on read-only workspace
    }
  }

  const lines = [
    `[AGK Session] project=${projectType} branch=${branch} profile=${cfg.profile || 'core'}`,
    `Paths: plans=${cfg.paths?.plans || 'plans'}/ docs=${cfg.paths?.docs || 'docs'}/ naming=${naming}`,
    activePlan ? `Active Plan: ${path.relative(root, activePlan).replaceAll('\\', '/')}` : 'Active Plan: none'
  ];
  if (previous?.stoppedAt && previous?.summary) {
    lines.push(`Previous Snapshot (${previous.stoppedAt}): ${previous.summary}`);
  }

  return {
    injectSteps: [
      { systemMessage: { systemMessage: lines.join('\n') } }
    ]
  };
}

module.exports = handle;
if (require.main === module) {
  writeOut(handle(readStdinJson()));
}
