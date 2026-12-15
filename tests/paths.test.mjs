import {target,planFile} from '../core/paths.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs'
test('cross-platform basename',()=>{
 for(const s of ['C:\\Dự án\\plan.md','D:/test/PLAN.md','\\\\server\\share\\plan.md','plan.md'])assert.ok(planFile(s,true))
 assert.ok(!planFile('XPLAN.md',true))
 assert.ok(!planFile('a/PLAN.md',false))
})
test('UTF-8 and path containment',t=>{
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'Dự án & (1)'))
 t.after(()=>fs.rmSync(d,{recursive:true,force:true}))
 for(const s of ['..','../fail','a/../fail','x:alt','CON.txt','\\\\server\\share','D:\\test','a.'])assert.throws(()=>target(d,s))
 const loc=target(d,'Kế hoạch.md')
 fs.writeFileSync(loc,'Nội dung\r\n')
 assert.equal(fs.readFileSync(loc,'utf8'),'Nội dung\r\n')
})
