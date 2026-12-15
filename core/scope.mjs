import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

export const kitRoot = fs.realpathSync(path.join(import.meta.dirname, '..'))

function fail(msg) {
  throw Error(msg)
}

export function git(args, dir = kitRoot, optional = false) {
  const r = spawnSync('git', args, {
    cwd: dir,
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' }
  })
  if (r.status !== 0) {
    if (optional && r.status === 128 && /not a git repository/.test(String(r.stderr))) return null
    fail('Git failed ' + args[0])
  }
  return r.stdout
}

export function scope(dir, customer = false) {
  if (!path.isAbsolute(dir) || ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR'].some((k) => process.env[k])) {
    fail('Unexpected Git environment or target')
  }
  const real = fs.realpathSync(dir)
  if (real !== path.resolve(dir) || real === path.parse(real).root) fail('Ambiguous target')
  const top = git(['rev-parse', '--show-toplevel'], dir, customer)
  if (top && fs.realpathSync(String(top).trimEnd()) !== real) fail('Unexpected parent repository')
  if (!customer && JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')).name !== 'ple-antigravity-open') {
    fail('Manifest mismatch')
  }
}
