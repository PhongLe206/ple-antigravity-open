import {validate} from '../tools/metadata.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
test('nested keys, headers, YAML alias and malformed input',()=>{
 for(const [f,v] of [
 ['a.json','{"nested":[{"Repository_URL":null}]}'],
 ['a.json','{bad'],['a.toml','[project.urls]\nSource="url"'],
 ['b.md','---\nRepo: test\n---\n'],
 ['a.yaml','---\nx: 1\n---\na: &a {scm: example}\nb: *a'],
 ['script.py','# Repository: old']])assert.throws(()=>validate(f,v))
 validate('manifest.json','{"name":"ple-antigravity-open","version":"1.0"}')
 validate('git.md','git rev-parse --show-toplevel')
})
