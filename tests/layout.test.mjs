import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {root} from '../tools/check-scope.mjs'
import policy from '../packaging/include.json' with {type:'json'}
test('no doubled kit paths or disabled entry points',()=>{
 for(const dir of ['catalog','adapters','core']){
 for(const rel of fs.readdirSync(path.join(root,dir),{recursive:true})){
 const file=path.join(root,dir,rel)
 if(!fs.statSync(file).isFile())continue
 const text=fs.readFileSync(file,'utf8')
 assert.ok(!text.includes('.agk/.agk/'),file)
 if(file.endsWith('SKILL.md'))for(const excluded of policy.exclude)assert.ok(!text.includes(path.basename(excluded)),file)
 }
 }
})
