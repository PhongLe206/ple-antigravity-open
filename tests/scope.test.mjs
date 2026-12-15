import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {check,scope,safe,git,root} from '../tools/check-scope.mjs'
function fixture(t){
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'agk-'))
 const dir=path.join(base,'Dự án (1)')
 fs.mkdirSync(dir)
 t.after(()=>fs.rmSync(base,{force:true,recursive:true}))
 for(const file of ['manifest.json','.gitignore'])fs.copyFileSync(path.join(root,file),path.join(dir,file))
 git(['init','-q'],dir)
 return {dir,base,add:(f,s)=>{fs.writeFileSync(path.join(dir,f),s);git(['add','-f','--',f],dir)}}
}
test('customer target and parent',t=>{
 const {base,dir}=fixture(t)
 process.env.GIT_CEILING_DIRECTORIES=path.dirname(base)
 try{scope(base,true)}finally{delete process.env.GIT_CEILING_DIRECTORIES}
 const sub=path.join(dir,'child')
 fs.mkdirSync(sub)
 assert.throws(()=>scope(sub,true),/parent/)
 assert.throws(()=>scope(''),/target/)
})
test('Unicode, lock and example',t=>{
 const {dir,add}=fixture(t)
 add('package-lock.json','{}')
 add('.env.example','KEY=')
 add('kế hoạch.md','✓')
 check(dir)
})
test('ignored tracked',t=>{
 const {dir,add}=fixture(t)
 add('ignored.log','example')
 assert.throws(()=>check(dir),/ignored/)
})
test('index independent of working copy',t=>{
 const {dir,add}=fixture(t)
 add('config.txt','token='+'x'.repeat(24))
 fs.writeFileSync(path.join(dir,'config.txt'),'safe')
 assert.throws(()=>check(dir),/Secret/)
})
test('rename and junction escape',t=>{
 const {base,dir}=fixture(t)
 fs.symlinkSync(base,path.join(dir,'external'),'junction')
 for(const target of ['../private','C:/elsewhere','external/output'])assert.throws(()=>safe(dir,target))
})
test('Git override',t=>{
 const {dir}=fixture(t)
 process.env.GIT_DIR='.'
 try{assert.throws(()=>check(dir),/environment/)}finally{delete process.env.GIT_DIR}
})
