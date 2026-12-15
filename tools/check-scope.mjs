import fs from 'node:fs'
import {createHash} from 'node:crypto'
import assets from '../packaging/assets.json' with {type:'json'}
import {validate} from './metadata.mjs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {git,scope,kitRoot} from '../core/scope.mjs'
export const root=kitRoot
export {git,scope}
function fail(msg){throw Error(msg)}
export function safe(dir,file){
 if(!file || /[\\:\x00-\x1f]|(^|\/)(?:\.{1,2}|\.git|)(?:\/|$)|[. ](\/|$)/i.test(file))fail('Unsafe path')
 if(/(^|\/)(?:\.env(?!\.example$)|node_modules\/|\.venv\/|\.runtime\/|reports\/)|\.(zip|key|pem|pfx|log)$/i.test(file))fail('Excluded '+file)
 let p=dir
 for(const part of file.split('/')){
  p=path.join(p,part)
  if(fs.lstatSync(p,{throwIfNoEntry:false})?.isSymbolicLink())fail('Link '+file)
 }
}
export function scan(file,b){
 if(Object.hasOwn(assets,file)&&assets[file]===createHash('sha256').update(b).digest('hex'))return
 if(b.length>2*1024*1024||b.includes(0))fail('Unexpected binary/size '+file)
 const s=new TextDecoder('utf-8',{fatal:true}).decode(b)
 validate(file,s)
 if(/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(s))fail('Secret '+file)
 for(const [,v] of s.matchAll(/(?:api[_-]?key|password|secret|token)["']?\s*[:=]\s*["']?([a-z0-9+/_=-]{20,})/ig)){
  const placeholder=/^(?:(?:ghp|polar|bb_live)_x+|your_[a-z_]+(?:here|secret|password|key)|base64_encoded_secret|(?:reset|verification)-token-from-email|newSecurePassword123|find_(?:minimax|openrouter)_api_key)$/i
  if(!placeholder.test(v))fail('Secret '+file)
 }
 if(/\.(?:cfg|ini|conf)$/i.test(file)&&/^\s*(repository|repositories|repo_url|scm)\s*[:=]/im.test(s))fail('Metadata '+file)
}
export function check(dir=root){
 scope(dir)
 const run=(...args)=>git(args,dir)
 const list=(...args)=>String(run(...args)).split('\0').filter(Boolean)
 const ignored=list('ls-files','-ci','--exclude-standard','-z')
 if(ignored.length)fail('Tracked ignored '+ignored[0])
 const changed=list('diff','--cached','--name-only','--no-renames','-z').concat(list('diff','--name-only','--no-renames','-z'))
 for(const f of changed.concat(list('ls-files','--others','--exclude-standard','-z')))safe(dir,f)
 run('diff','--cached','--check')
 for(const entry of list('ls-files','-s','-z')){
  const [head,f]=entry.split('\t'),[mode,oid,stage]=head.split(' ')
  if(!/^100(644|755)$/.test(mode)||stage!=='0')fail('Invalid index entry '+f)
  safe(dir,f)
  scan(f,run('cat-file','blob',oid))
 }
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{check();console.log('Git scope OK')}catch(e){console.error(e.message);process.exitCode=2}
}
