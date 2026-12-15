import test from 'node:test'
import assert from 'node:assert/strict'
import {record,dashboard} from '../core/metrics.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
test('offline metrics discard raw data and malformed input',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'agk-metrics-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 process.env.AGK_METRICS='1'
 record(dir,'doctor',true,10)
 record(dir,'<script>',false,20)
 fs.appendFileSync(path.join(dir,'.agk/logs/events.jsonl'),'broken')
 const html=dashboard(dir)
 assert.ok(html.includes('1 lượt')&&!html.includes('<script>')&&html.includes('N/A'))
})
