import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { kitRoot } from '../core/scope.mjs'

function resolvePython() {
  const venvPy = process.platform === 'win32'
    ? path.join(kitRoot, '.venv', 'Scripts', 'python.exe')
    : path.join(kitRoot, '.venv', 'bin', 'python')
  if (fs.existsSync(venvPy)) return venvPy
  return process.platform === 'win32' ? 'python' : 'python3'
}

test('agk-skill-creator rebuilt provider-neutral Python scripts run offline without mutating skills', (t) => {
  const py = resolvePython()
  const skillDir = path.join(kitRoot, 'catalog', 'skills', 'agk-skill-creator')
  const evalSet = path.join(skillDir, 'assets', 'sample-eval-set.json')
  const env = { ...process.env, PYTHONDONTWRITEBYTECODE: '1' }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agk-py-'))
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }))
  const tmpSkill = path.join(tmpDir, 'skill')
  fs.cpSync(skillDir, tmpSkill, { recursive: true })
  const origMd = fs.readFileSync(path.join(tmpSkill, 'SKILL.md'), 'utf8')

  const evalOut = path.join(tmpDir, 'eval.json')
  const evalRes = spawnSync(py, [
    '-B',
    path.join(skillDir, 'scripts', 'run_eval.py'),
    '--eval-set', evalSet,
    '--skill-path', tmpSkill,
    '--mode', 'local',
    '--output', evalOut
  ], { encoding: 'utf8', timeout: 15000, env })
  assert.equal(evalRes.status, 0, evalRes.stderr)
  const evalJson = JSON.parse(fs.readFileSync(evalOut, 'utf8'))
  assert.equal(evalJson.provider_mode, 'local')
  assert.ok(typeof evalJson.summary.precision === 'number')
  assert.ok(typeof evalJson.summary.recall === 'number')
  assert.ok(typeof evalJson.summary.f1 === 'number')

  const impRes = spawnSync(py, [
    '-B',
    path.join(skillDir, 'scripts', 'improve_description.py'),
    '--skill-path', tmpSkill,
    '--eval-results', evalOut,
    '--mode', 'local'
  ], { encoding: 'utf8', timeout: 15000, env })
  assert.equal(impRes.status, 0, impRes.stderr)
  const impJson = JSON.parse(impRes.stdout)
  assert.equal(impJson.applied, false)
  assert.ok(typeof impJson.description === 'string' && impJson.description.length > 10)
  assert.equal(fs.readFileSync(path.join(tmpSkill, 'SKILL.md'), 'utf8'), origMd)

  // Verify live host mode refuses without explicit --allow-host-llm
  const gateRes = spawnSync(py, [
    '-B',
    path.join(skillDir, 'scripts', 'improve_description.py'),
    '--skill-path', tmpSkill,
    '--eval-results', evalOut,
    '--mode', 'agy'
  ], { encoding: 'utf8', timeout: 15000, env })
  assert.notEqual(gateRes.status, 0)

  const resultsDir = path.join(tmpDir, 'loop-results')
  const loopRes = spawnSync(py, [
    '-B',
    path.join(skillDir, 'scripts', 'run_loop.py'),
    '--skill-path', tmpSkill,
    '--eval-set', evalSet,
    '--max-iterations', '2',
    '--mode', 'local',
    '--report', 'none',
    '--results-dir', resultsDir
  ], { encoding: 'utf8', timeout: 15000, env })
  assert.equal(loopRes.status, 0, loopRes.stderr)
  const loopJson = JSON.parse(fs.readFileSync(path.join(resultsDir, 'results.json'), 'utf8'))
  assert.ok(loopJson.history.length <= 2)
  assert.equal(fs.readFileSync(path.join(tmpSkill, 'SKILL.md'), 'utf8'), origMd)

  const mcpEval = path.join(kitRoot, 'catalog', 'skills', 'agk-mcp-builder', 'scripts', 'evaluation.py')
  const hasMcp = spawnSync(py, ['-B', '-c', 'import mcp'], { encoding: 'utf8', env }).status === 0
  if (hasMcp) {
    const mcpHelp = spawnSync(py, ['-B', mcpEval, '--help'], { encoding: 'utf8', timeout: 15000, env })
    assert.equal(mcpHelp.status, 0, mcpHelp.stderr)
  } else {
    const astCheck = spawnSync(py, ['-B', '-c', 'import ast,pathlib;ast.parse(pathlib.Path(r"' + mcpEval + '").read_text(encoding="utf-8"))'], { encoding: 'utf8', env })
    assert.equal(astCheck.status, 0, astCheck.stderr)
  }
})
