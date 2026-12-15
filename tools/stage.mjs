import {check,git,root,safe,scan} from './check-scope.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
export function stage(dir=root){
 check(dir)
 const run=(...a)=>git(a,dir)
 if(run('status','--porcelain','-z').length)throw Error('Dirty checkout')
 const commit=String(run('rev-parse','HEAD')).trim()
 const read=f=>run('show',commit+':'+f)
 const {files,roots,exclude=[],excludeDirs=[]}=JSON.parse(read('packaging/include.json'))
 const entries=String(run('ls-tree','--name-only','-rz',commit)).split('\0').filter(Boolean)
 const selected=entries.filter(f=>!exclude.includes(f)&&!excludeDirs.some(d=>f===d||f.startsWith(d+'/'))&&(files.includes(f)||roots.includes(f.split('/')[0])))
 if(files.some(f=>!entries.includes(f)))throw Error('Missing required files')
 safe(dir,'dist')
 fs.mkdirSync(path.join(dir,'dist'),{recursive:true})
 const tmp=fs.mkdtempSync(path.join(dir,'dist','stage-'))
 const sums={}
 for(const f of selected){
  safe(dir,f)
  const bytes=read(f)
  scan(f,bytes)
  const dest=path.join(tmp,f)
  fs.mkdirSync(path.dirname(dest),{recursive:true})
  fs.writeFileSync(dest,bytes,{flag:'wx'})
  sums[f]=createHash('sha256').update(bytes).digest('hex')
 }
 return {tmp,commit,sums}
}
