import test from 'node:test'
import assert from 'node:assert/strict'
import {root,scan} from '../tools/check-scope.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {parse} from 'yaml'
test('catalog metadata, secret checks and 88 IDs',()=>{
 const ids=new Set()
 for(const f of fs.readdirSync(path.join(root,'catalog'),{recursive:true})){
  const p=path.join(root,'catalog',f)
  if(!fs.statSync(p).isFile())continue
  const data=fs.readFileSync(p)
  scan('catalog/'+f.replaceAll('\\','/'),data)
  if(path.basename(p)==='SKILL.md'){
   const {name}=parse(data.toString().split(/^---\s*$/m)[1])
   assert.equal(name,path.basename(path.dirname(p)))
   assert.ok(!ids.has(name))
   ids.add(name)
  }
 }
 assert.equal(ids.size,88)
})
