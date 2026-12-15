import test from 'node:test'
import assert from 'node:assert/strict'
import {config} from '../core/config.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
test('configuration order and protected keys',t=>{
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'agk-conf-'))
 t.after(()=>fs.rmSync(home,{recursive:true,force:true}))
 const dir=path.join(home,'repo')
 for(const p of [home,dir])fs.mkdirSync(path.join(p,'.agk'),{recursive:true})
 fs.writeFileSync(path.join(dir,'.agk/config.json'),'{"platform":"antigravity"}')
 fs.writeFileSync(path.join(dir,'.agk/antigravity.json'),'{"profile":"full"}')
 const get=(flags={},env={})=>config(dir,flags,env,home)
 assert.equal(get().sources.profile,'adapter')
 assert.equal(get({profile:'full'},{AGK_PROFILE:'core'}).sources.profile,'flags')
 for(const opts of [{privacyBlock:false},{paths:{plans:'..'}},{platform:'other'},{bad:1}])assert.throws(()=>get(opts))
})
