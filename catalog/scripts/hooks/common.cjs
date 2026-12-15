'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function readStdinJson() {
  try {
    const raw = fs.readFileSync(0, 'utf8').trim();
    return raw ? JSON.parse(raw) : {};
  } catch {
    return null;
  }
}

function writeOut(obj) {
  process.stdout.write(JSON.stringify(obj || {}));
}

function getWorkspaceRoot(input) {
  const candidate = (Array.isArray(input?.workspacePaths) && input.workspacePaths[0]) || input?.cwd || process.cwd();
  try {
    return fs.realpathSync(candidate);
  } catch {
    return path.resolve(candidate);
  }
}

function loadAgkConfig(root) {
  const files = [
    path.join(root, '.agk', 'config.json'),
    path.join(root, '.agk', 'antigravity.json'),
    path.join(root, '.agk', 'config.local.json')
  ];
  const cfg = {
    profile: 'core',
    paths: { plans: 'plans', docs: 'docs' },
    hooks: {
      enabled: true,
      simplifyGate: { enabled: true, enforce: false, locDelta: 400, fileCount: 8, singleFileLoc: 200 },
      workflowArtifactGate: { enabled: false },
      teamContext: { enabled: false },
      strictFileNaming: { enabled: false }
    }
  };
  for (const f of files) {
    if (!fs.existsSync(f)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(f, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        if (parsed.profile) cfg.profile = parsed.profile;
        if (parsed.paths) cfg.paths = { ...cfg.paths, ...parsed.paths };
        if (parsed.hooks && typeof parsed.hooks === 'object') {
          cfg.hooks = { ...cfg.hooks, ...parsed.hooks };
        }
      }
    } catch {
      // Ignore malformed optional config in fail-open hook helper
    }
  }
  return cfg;
}

function getStateFile(root, input, name = 'hook-state.json') {
  const art = input?.artifactDirectoryPath;
  if (art && typeof art === 'string') {
    try {
      const scratch = path.join(art, 'scratch');
      fs.mkdirSync(scratch, { recursive: true });
      return path.join(scratch, `.agk-${name}`);
    } catch {
      // Fallback to workspace .agk/state
    }
  }
  const stateDir = path.join(root, '.agk', 'state');
  fs.mkdirSync(stateDir, { recursive: true });
  return path.join(stateDir, name);
}

function readJsonSafe(file, fallback = {}) {
  try {
    if (!fs.existsSync(file)) return fallback;
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function gitSafe(args, cwd) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', timeout: 2500, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

function resolveActivePlan(root, cfg) {
  const state = readJsonSafe(path.join(root, '.agk', 'state', 'active-plan.json'), null);
  if (state?.planDir) {
    const abs = path.isAbsolute(state.planDir) ? state.planDir : path.resolve(root, state.planDir);
    if (fs.existsSync(path.join(abs, 'plan.md'))) return abs;
  }
  const plansDir = path.join(root, cfg.paths?.plans || 'plans');
  if (!fs.existsSync(plansDir)) return null;
  try {
    const candidates = fs.readdirSync(plansDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && fs.existsSync(path.join(plansDir, d.name, 'plan.md')))
      .map((d) => d.name)
      .sort()
      .reverse();
    return candidates[0] ? path.join(plansDir, candidates[0]) : null;
  } catch {
    return null;
  }
}

function isPlanMarkdown(filePath) {
  if (typeof filePath !== 'string' || !filePath) return false;
  const base = (process.platform === 'win32' ? path.win32 : path.posix).basename(filePath);
  return (process.platform === 'win32' ? base.toLowerCase() : base) === 'plan.md';
}

module.exports = {
  readStdinJson,
  writeOut,
  getWorkspaceRoot,
  loadAgkConfig,
  getStateFile,
  readJsonSafe,
  writeJsonAtomic,
  gitSafe,
  resolveActivePlan,
  isPlanMarkdown
};
