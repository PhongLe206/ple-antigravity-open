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
  readJsonSafe
} = require('./common.cjs');

function handle(input) {
  if (!input || typeof input !== 'object') return {};
  const root = getWorkspaceRoot(input);
  const cfg = loadAgkConfig(root);
  if (cfg.hooks?.enabled === false) return {};

  const toolName = String(input?.toolCall?.name || '').toLowerCase();
  const args = input?.toolCall?.args || {};
  const field = toolName === 'swarm' ? 'brief' : 'Prompt';
  const existing = typeof args[field] === 'string' ? args[field] : '';
  if (!existing || existing.includes('AGK Context:')) return {};

  const branch = gitSafe(['branch', '--show-current'], root) || 'none';
  const activePlan = resolveActivePlan(root, cfg);
  const relPlan = activePlan ? path.relative(root, activePlan).replaceAll('\\', '/') : 'none';

  const block = [
    '',
    'AGK Context:',
    `- Workspace: ${root}`,
    `- Branch: ${branch}`,
    `- Plans dir: ${cfg.paths?.plans || 'plans'}/`,
    `- Active plan: ${relPlan}`
  ];

  if (cfg.hooks?.teamContext?.enabled) {
    const tasksFile = path.join(root, '.agk', 'state', 'tasks.json');
    const tasks = readJsonSafe(tasksFile, null);
    if (Array.isArray(tasks?.items) && tasks.items.length) {
      const summary = tasks.items.slice(0, 8).map((t) => `${t.id || t.title}:${t.status || 'pending'}`).join(', ');
      block.push(`- Team tasks: ${summary}`);
    }
  }

  return {
    decision: 'allow',
    overwrite: {
      [field]: existing + '\n' + block.join('\n')
    }
  };
}

module.exports = handle;
if (require.main === module) {
  writeOut(handle(readStdinJson()));
}
