import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { root } from '../tools/check-scope.mjs'

const hooksDir = path.join(root, 'catalog/scripts/hooks')

function runHook(scriptName, payload, cwd, extraEnv = {}) {
  const res = spawnSync(process.execPath, [path.join(hooksDir, scriptName)], {
    cwd,
    input: typeof payload === 'string' ? payload : JSON.stringify(payload),
    encoding: 'utf8',
    env: { ...process.env, ...extraEnv }
  })
  assert.equal(res.status, 0, `${scriptName} exited ${res.status}: ${res.stderr}`)
  return JSON.parse(res.stdout || '{}')
}

test('SessionStart, SubagentContext, PostToolUse, PreInvocation, PostInvocation, and Stop contracts', (t) => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'agk-hooks-e2e-'))
  t.after(() => fs.rmSync(ws, { recursive: true, force: true }))
  assert.equal(spawnSync('git', ['init', '-q'], { cwd: ws }).status, 0)
  fs.mkdirSync(path.join(ws, '.agk/state/artifacts'), { recursive: true })
  fs.mkdirSync(path.join(ws, 'plans/261216-demo'), { recursive: true })

  // 1. SessionStart
  const ss = runHook('session-start.cjs', {
    conversationId: 'conv-1',
    workspacePaths: [ws],
    cwd: ws,
    hookEventName: 'SessionStart'
  }, ws)
  assert.ok(ss.injectSteps[0].systemMessage.systemMessage.includes('[AGK Session]'))
  assert.ok(fs.existsSync(path.join(ws, '.agk/state/sessions.json')))

  // 2. SubagentContext + team-context-inject
  fs.writeFileSync(path.join(ws, '.agk/config.json'), JSON.stringify({
    schemaVersion: 1,
    platform: 'antigravity',
    profile: 'core',
    paths: { plans: 'plans', docs: 'docs' },
    privacyBlock: true,
    hooks: {
      enabled: true,
      teamContext: { enabled: true },
      workflowArtifactGate: { enabled: true },
      strictFileNaming: { enabled: true },
      simplifyGate: { enabled: true, enforce: true, locDelta: 2, fileCount: 1, singleFileLoc: 2 }
    }
  }))
  fs.writeFileSync(path.join(ws, '.agk/state/tasks.json'), JSON.stringify({ items: [{ id: 'T1', status: 'in_progress' }] }))

  const sub1 = runHook('subagent-context.cjs', {
    conversationId: 'conv-1',
    workspacePaths: [ws],
    cwd: ws,
    toolCall: { id: 'tc1', name: 'invoke_subagent', args: { Prompt: 'Investigate auth' } }
  }, ws)
  assert.equal(sub1.decision, 'allow')
  assert.ok(sub1.overwrite.Prompt.includes('AGK Context:'))
  assert.ok(sub1.overwrite.Prompt.includes('Team tasks: T1:in_progress'))

  // Idempotent: second run on already-injected prompt makes no overwrite
  const sub2 = runHook('subagent-context.cjs', {
    conversationId: 'conv-1',
    workspacePaths: [ws],
    cwd: ws,
    toolCall: { id: 'tc2', name: 'invoke_subagent', args: { Prompt: sub1.overwrite.Prompt } }
  }, ws)
  assert.deepEqual(sub2, {})

  // 3. FileGuard (descriptive-name)
  const fgBad = runHook('file-guard.cjs', {
    workspacePaths: [ws],
    cwd: ws,
    toolCall: { id: 'tc3', name: 'write_file', args: { TargetFile: path.join(ws, 'plans/report.md') } }
  }, ws)
  assert.equal(fgBad.decision, 'deny')
  const fgOk = runHook('file-guard.cjs', {
    workspacePaths: [ws],
    cwd: ws,
    toolCall: { id: 'tc4', name: 'write_file', args: { TargetFile: path.join(ws, 'plans/261216-demo/phase-01-init.md') } }
  }, ws)
  assert.deepEqual(fgOk, {})

  // 4. PostToolUse (plan-format-kanban + state mark)
  const planPath = path.join(ws, 'plans/261216-demo/plan.md')
  fs.writeFileSync(planPath, '# Plan\n- [phase-01-missing.md](phase-01-missing.md)\n')
  const ptu = runHook('post-tool-use.cjs', {
    conversationId: 'conv-1',
    workspacePaths: [ws],
    cwd: ws,
    toolCall: { id: 'tc5', name: 'write_file', args: { TargetFile: planPath } }
  }, ws)
  assert.ok(ptu.overwriteResult.includes('human-readable'))
  assert.ok(ptu.overwriteResult.includes('Broken plan link'))

  // 5. PostInvocation (cook-after-plan-reminder) fires once, not twice
  const postInv1 = runHook('post-invocation.cjs', {
    conversationId: 'conv-1',
    workspacePaths: [ws],
    cwd: ws
  }, ws)
  assert.ok(postInv1.injectSteps[0].systemMessage.systemMessage.includes('AGK Post-Plan Handoff'))
  const postInv2 = runHook('post-invocation.cjs', {
    conversationId: 'conv-1',
    workspacePaths: [ws],
    cwd: ws
  }, ws)
  assert.deepEqual(postInv2, {})

  // 6. PreInvocation: invocationNum > 0 is debounced; invocationNum == 0 triggers simplify-gate & artifact-gate
  fs.writeFileSync(path.join(ws, 'a.txt'), '1\n2\n3\n4\n')
  assert.equal(spawnSync('git', ['add', 'a.txt'], { cwd: ws }).status, 0)
  assert.equal(spawnSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@e.invalid', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'init'], { cwd: ws }).status, 0)
  fs.writeFileSync(path.join(ws, 'a.txt'), '1\n2\n3\n4\n5\n6\n7\n')

  const preSkipped = runHook('pre-invocation.cjs', {
    conversationId: 'conv-1',
    workspacePaths: [ws],
    cwd: ws,
    invocationNum: 1,
    lastUserInput: 'ship this now'
  }, ws)
  assert.deepEqual(preSkipped, {})

  const preFired = runHook('pre-invocation.cjs', {
    conversationId: 'conv-1',
    workspacePaths: [ws],
    cwd: ws,
    invocationNum: 0,
    lastUserInput: 'ship this now'
  }, ws)
  assert.equal(preFired.terminationBehavior, 'terminate')
  const preMsg = JSON.stringify(preFired.injectSteps)
  assert.ok(preMsg.includes('AGK Dev Rules'))
  assert.ok(preMsg.includes('AGK Simplify Gate'))
  assert.ok(preMsg.includes('AGK Artifact Gate'))

  // Bypass simplify gate via env var
  const preBypass = runHook('pre-invocation.cjs', {
    conversationId: 'conv-1',
    workspacePaths: [ws],
    cwd: ws,
    invocationNum: 0,
    lastUserInput: 'ship this now'
  }, ws, { AGK_SIMPLIFY_DISABLED: '1' })
  assert.equal(preBypass.terminationBehavior, undefined)

  // 7. Stop hook persists snapshot once and ignores duplicate Stop
  const st1 = runHook('session-stop.cjs', {
    conversationId: 'conv-1',
    workspacePaths: [ws],
    cwd: ws,
    terminationReason: 'NO_TOOL_CALL',
    continuationActive: false
  }, ws)
  assert.deepEqual(st1, {})
  const sessions = JSON.parse(fs.readFileSync(path.join(ws, '.agk/state/sessions.json'), 'utf8'))
  assert.equal(sessions['conv-1'].lastStopReason, 'NO_TOOL_CALL')
})

test('PrivacyGuard and ScoutBlock enforce paths, shell commands, and fail-safe input', (t) => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'agk-guard-'))
  t.after(() => fs.rmSync(ws, { recursive: true, force: true }))

  // Privacy guard on shell command
  assert.equal(runHook('privacy-guard.cjs', {
    workspacePaths: [ws],
    cwd: ws,
    toolCall: { name: 'run_command', args: { CommandLine: 'cat .env' } }
  }, ws).decision, 'deny')

  assert.deepEqual(runHook('privacy-guard.cjs', {
    workspacePaths: [ws],
    cwd: ws,
    toolCall: { name: 'run_command', args: { CommandLine: 'cat .env.example' } }
  }, ws), {})

  // Invalid JSON to privacy-guard fails closed
  assert.equal(runHook('privacy-guard.cjs', '{bad-json', ws).decision, 'deny')

  // Scout block allows npm test and blocks node_modules traversal
  assert.deepEqual(runHook('scout-block.cjs', {
    workspacePaths: [ws],
    cwd: ws,
    toolCall: { name: 'run_command', args: { CommandLine: 'npm test' } }
  }, ws), {})

  assert.equal(runHook('scout-block.cjs', {
    workspacePaths: [ws],
    cwd: ws,
    toolCall: { name: 'find_by_name', args: { SearchDirectory: path.join(ws, 'node_modules/pkg') } }
  }, ws).decision, 'deny')

  assert.deepEqual(runHook('scout-block.cjs', {
    workspacePaths: [ws],
    cwd: ws,
    toolCall: { name: 'view_file', args: { AbsolutePath: path.join(ws, 'src/index.mjs') } }
  }, ws), {})
})
