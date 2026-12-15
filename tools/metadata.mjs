import {parseAllDocuments} from 'yaml'
import TOML from '@iarna/toml'
import {parse as json} from 'jsonc-parser'
import path from 'node:path'
const banned=/^(repository|repositories|repositoryurl|repo|repourl|vcs|scm|sourcecode)$/
function key(s){return s.toLowerCase().replace(/[^a-z0-9]/g,'')}
function visit(o,parents=[]){
 if(!o||typeof o!=='object')return
 for(const [k,v] of Object.entries(o)){
  const name=key(k)
  if(banned.test(name)||(name==='source'&&parents.includes('urls')))throw Error('Repository field at '+parents.concat(k).join('.'))
  visit(v,parents.concat(name))
 }
}
export function validate(file,text){
 const ext=path.extname(file)
 for(const [,k] of text.matchAll(/^\s*(?:#|\/\/|;|\*)\s*([\w.-]+)\s*[:=]/gm))if(banned.test(key(k)))throw Error('Repository header')
 if(/\.jsonc?(?:\.example)?$/.test(file)){
  let errors=[]
  const data=json(text,errors,{allowTrailingComma:ext==='.jsonc',disallowComments:ext!=='.jsonc'})
  if(errors.length)throw Error('Invalid JSON')
  visit(data)
 }
 if(ext==='.toml')visit(TOML.parse(text))
 const front=ext==='.md'&&text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)
 if(/\.ya?ml$/.test(file)||front){
  for(const doc of parseAllDocuments(front?front[1]:text)){
   if(doc.errors.length)throw doc.errors[0]
   visit(doc.toJS({maxAliasCount:50}))
  }
 }
}
