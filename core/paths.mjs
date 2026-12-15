import path from 'node:path'
import fs from 'node:fs'
export function planFile(f,windows=process.platform==='win32'){
 const base=(windows?path.win32:path.posix).basename(f)
 return (windows?base.toLowerCase():base)==='plan.md'
}
export function target(root,relative){
 if(!path.isAbsolute(root)||!relative||/[:\x00-\x1f]|^[\\/]/.test(relative))throw Error('Invalid root or path')
 const base=fs.realpathSync(root)
 let current=base
 for(const segment of relative.split(/[\\/]/)){
  if(!segment||/[. ]$|[<>?"*|]|^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|$)/i.test(segment))throw Error('Invalid segment')
  current=path.join(current,segment)
  if(fs.lstatSync(current,{throwIfNoEntry:false})?.isSymbolicLink())throw Error('Unexpected link')
 }
 const rel=path.relative(base,current)
 if(!rel||path.isAbsolute(rel)||rel.split(path.sep)[0]==='..')throw Error('Unexpected boundary')
 return current
}
