import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {root,git} from '../tools/check-scope.mjs'
import {stage} from '../tools/stage.mjs'
import includePolicy from '../packaging/include.json' with {type:'json'}

test('exact committed content, no local files',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'agk-pack-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const run=(...args)=>git(args,dir)
 run('init','-q')
 const stagedInputs=[...new Set(['manifest.json','.gitignore','packaging/include.json',...includePolicy.files])]
 for(const f of stagedInputs){
  const dest=path.join(dir,f)
  fs.mkdirSync(path.dirname(dest),{recursive:true})
  fs.copyFileSync(path.join(root,f),dest)
 }
 fs.writeFileSync(path.join(dir,'.env'),'private')
 run('add','--',...stagedInputs)
 run('-c','user.name=Fixture','-c','user.email=test@example.invalid','-c','commit.gpgsign=false','commit','-qm','fixture')
 const {tmp,sums}=stage(dir)
 const expected=includePolicy.files.slice().sort()
 assert.deepEqual(Object.keys(sums).sort(),expected)
 assert.ok(!fs.existsSync(path.join(tmp,'.env')))
 fs.appendFileSync(path.join(dir,'manifest.json'),' ')
 assert.throws(()=>stage(dir),/Dirty/)
})
