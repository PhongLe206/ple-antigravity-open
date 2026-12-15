'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {
  readStdinJson,
  writeOut,
  getWorkspaceRoot,
  loadAgkConfig,
  getStateFile,
  readJsonSafe,
  writeJsonAtomic,
  gitSafe,
  resolveActivePlan
} = require('./common.cjs');

const HARD_VERB_RE = /\b(ship|merge|pr|deploy|publish)\b/i;
const SOFT_VERB_RE = /\b(commit|finalize|release)\b/i;

function computeDiffStats(root) {
  const numstat = gitSafe(['diff', '--numstat', 'HEAD'], root);
  if (!numstat) return { locDelta: 0, fileCount: 0, maxFileLoc: 0 };
  let locDelta = 0;
  let fileCount = 0;
  let maxFileLoc = 0;
  for (const line of numstat.split(/\r?\n/)) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 3) continue;
    const add = Number.parseInt(parts[0], 10) || 0;
    const del = Number.parseInt(parts[1], 10) || 0;
    const total = add + del;
    locDelta += total;
    fileCount += 1;
    if (total > maxFileLoc) maxFileLoc = total;
  }
  return { locDelta, fileCount, maxFileLoc };
}

function estimateCustomizationTokens(root, cfg) {
  const pluginSkillsDir = path.join(root, '.agk', 'plugin', 'skills');
  const altSkillsDir = path.join(root, 'catalog', 'skills');
  const dir = fs.existsSync(pluginSkillsDir) ? pluginSkillsDir : altSkillsDir;
  if (!fs.existsSync(dir)) return 0;
  let chars = 0;
  try {
    for (const d of fs.readdirSync(dir)) {
      const f = path.join(dir, d, 'SKILL.md');
      if (!fs.existsSync(f)) continue;
      const head = fs.readFileSync(f, 'utf8').slice(0, 450);
      chars += head.length;
    }
  } catch {
    return 0;
  }
  // Rough 4 chars/token heuristic for advisory budget monitoring only
  return Math.ceil(chars / 4);
}

function validateWorkflowArtifacts(root, cfg, input) {
  const required = ['verification.json', 'review-decision.json'];
  const artDirs = [
    path.join(root, '.agk', 'state', 'artifacts'),
    input?.artifactDirectoryPath ? path.join(input.artifactDirectoryPath, 'scratch') : null
  ].filter(Boolean);
  const missing = [];
  for (const name of required) {
    const found = artDirs.some((d) => fs.existsSync(path.join(d, name)));
    if (!found) missing.push(name);
  }
  return { ok: missing.length === 0, missing };
}

function handle(input) {
  if (!input || typeof input !== 'object') return {};
  const invNum = Number.isInteger(input.invocationNum) ? input.invocationNum : 0;
  if (invNum > 0) return {}; // Fire once per turn at invocationNum == 0

  const root = getWorkspaceRoot(input);
  const cfg = loadAgkConfig(root);
  if (cfg.hooks?.enabled === false) return {};

  const convId = input.conversationId || 'default';
  const stateFile = getStateFile(root, input);
  const state = readJsonSafe(stateFile, {});
  const convState = state[convId] || {};

  const steps = [];
  let terminationBehavior = '';

  // 1. One-time dev rules & active plan reminder per conversation
  if (!convState.rulesReminded) {
    const activePlan = resolveActivePlan(root, cfg);
    const relPlan = activePlan ? path.relative(root, activePlan).replaceAll('\\', '/') : 'none';
    steps.push({
      systemMessage: {
        systemMessage: `[AGK Dev Rules] Active plan: ${relPlan} | Keep changes scoped, preserve secrets, and run targeted verification tests.`
      }
    });
    convState.rulesReminded = true;
  }

  // 2. Simplify gate on ship/commit verbs
  const userText = String(input.lastUserInput || '');
  const simplifyCfg = cfg.hooks?.simplifyGate || {};
  const simplifyDisabled = process.env.AGK_SIMPLIFY_DISABLED === '1' || simplifyCfg.enabled === false;
  if (!simplifyDisabled && (HARD_VERB_RE.test(userText) || SOFT_VERB_RE.test(userText))) {
    const stats = computeDiffStats(root);
    const locLimit = simplifyCfg.locDelta ?? 400;
    const fileLimit = simplifyCfg.fileCount ?? 8;
    const singleLimit = simplifyCfg.singleFileLoc ?? 200;
    if (stats.locDelta > locLimit || stats.fileCount > fileLimit || stats.maxFileLoc > singleLimit) {
      const msg = `[AGK Simplify Gate] Uncommitted diff (${stats.locDelta} LOC across ${stats.fileCount} files) exceeds simplify threshold; review and simplify before shipping.`;
      if (simplifyCfg.enforce && HARD_VERB_RE.test(userText)) {
        steps.push({ errorMessage: { userMessage: msg } });
        terminationBehavior = 'terminate';
      } else {
        steps.push({ systemMessage: { systemMessage: msg } });
      }
    }
  }

  // 3. Opt-in workflow artifact gate
  if (cfg.hooks?.workflowArtifactGate?.enabled && HARD_VERB_RE.test(userText)) {
    const gate = validateWorkflowArtifacts(root, cfg, input);
    if (!gate.ok) {
      steps.push({
        systemMessage: {
          systemMessage: `[AGK Artifact Gate] Missing review/verification artifacts: ${gate.missing.join(', ')}.`
        }
      });
    }
  }

  // 4. Customization budget advisory (20,000 token Antigravity limit, warn >= 80%)
  if (!convState.budgetWarned) {
    const estTokens = estimateCustomizationTokens(root, cfg);
    if (estTokens >= 16000) {
      steps.push({
        systemMessage: {
          systemMessage: `[AGK Context Budget] Estimated customization index ~${estTokens}/20000 tokens (>=80%). Consider switching to 'core' or domain profile.`
        }
      });
      convState.budgetWarned = true;
    }
  }

  state[convId] = convState;
  try {
    writeJsonAtomic(stateFile, state);
  } catch {
    // Fail-open
  }

  if (!steps.length && !terminationBehavior) return {};
  const out = { injectSteps: steps };
  if (terminationBehavior) out.terminationBehavior = terminationBehavior;
  return out;
}

module.exports = handle;
module.exports.validateWorkflowArtifacts = validateWorkflowArtifacts;
if (require.main === module) {
  writeOut(handle(readStdinJson()));
}
