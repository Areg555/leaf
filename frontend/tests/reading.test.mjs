import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import ts from 'typescript'
const dir = mkdtempSync(join(tmpdir(), 'leaf-reading-'))
const require = createRequire(import.meta.url)
for (const name of ['types', 'reading']) {
  const source = readFileSync(new URL(`../src/${name}.ts`, import.meta.url), 'utf8')
  const output = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  writeFileSync(join(dir, `${name}.js`), output)
}
const r = require(join(dir,'reading.js'))
const { DEFAULT_STATE } = require(join(dir,'types.js'))
rmSync(dir,{recursive:true,force:true})
test('daily goal and streak completion',()=>{
  const before=r.addSeconds(DEFAULT_STATE,599),after=r.addSeconds(before,1)
  assert.equal(before.days[r.dayKey()].done,false)
  assert.equal(after.days[r.dayKey()].done,true)
  assert.equal(r.currentStreak(after.days),1)
  assert.equal(r.longestStreak(after.days),1)
  assert.equal(r.goalPercent(after),100)
})
test('current streak remains until a full day is missed',()=>{
  const days={ [r.dayKey(r.dayAgo(1))]:{done:true,seconds:600},[r.dayKey(r.dayAgo(2))]:{done:true,seconds:600} }
  assert.equal(r.currentStreak(days),2)
  delete days[r.dayKey(r.dayAgo(1))]
  assert.equal(r.currentStreak(days),0)
  assert.equal(r.longestStreak(days),1)
})
test('text pagination preserves content and handles empty text',()=>{
  const text='A sentence with spaces.\n'.repeat(1000)
  const pages=r.textPages(text)
  assert.ok(pages.length>1)
  assert.equal(pages.join(''),text)
  assert.deepEqual(r.textPages(''),[''])
})
