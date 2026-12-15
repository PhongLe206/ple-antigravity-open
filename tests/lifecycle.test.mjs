import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {spawnSync} from 'node:child_process'
import {lifecycle} from '../core/lifecycle.mjs'
test('dry-run, install, repeat, fault, update, rollback, conflict',t=>{
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'agk-test-'))
 t.after(()=>fs.rmSync(d,{recursive:true,force:true}))
 assert.equal(spawnSync('git',['init','-q'],{cwd:d}).status,0)
 const opts={disabled:['agk-plan','agk-scout','agk-cook','agk-debug','agk-test','agk-code-review']}
 const plus={...opts,disabled:opts.disabled.slice(1)}
 assert.equal(lifecycle('install',d,opts).applied,false)
 assert.ok(!fs.existsSync(path.join(d,'.agk')))
 const first=lifecycle('install',d,opts,true)
 assert.ok(first.applied)
 assert.equal(lifecycle('install',d,opts,true).change,false)
 assert.throws(()=>lifecycle('update',d,plus,true,null,()=>{throw Error('fault')}),/fault/)
 assert.ok(lifecycle('verify',d).ok)
 const update=lifecycle('update',d,plus,true)
 assert.ok(update.applied)
 assert.equal(lifecycle('rollback',d,{},true,update.transaction).digest,first.digest)
 fs.appendFileSync(path.join(d,'.agk/plugin/plugin.json'),' ')
 assert.throws(()=>lifecycle('update',d,plus,true),/edited/)
 assert.ok(!lifecycle('verify',d).ok)
})
