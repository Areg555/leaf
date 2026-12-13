import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import ts from 'typescript'
const dir = mkdtempSync(join(tmpdir(), 'lamphour-reading-'))
const require = createRequire(import.meta.url)
for (const name of ['types', 'reading', 'narration']) {
  const source = readFileSync(new URL(`../src/${name}.ts`, import.meta.url), 'utf8')
  const output = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  writeFileSync(join(dir, `${name}.js`), output)
}
const { sentences, speechChunks } = require(join(dir,'narration.js'))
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
test('TXT marks follow exact offsets across repeated phrases and Unicode', () => {
  const text = '🌱 rain\nthen rain'
  const mark = { page: 2, text: 'rain', start: text.lastIndexOf('rain') }
  assert.deepEqual(r.markedRanges(text, 2, [mark]), [{ start: 13, end: 17 }])
  assert.deepEqual(r.markedRanges(text, 1, [mark]), [])
  assert.deepEqual(r.markedRanges('different words', 2, [mark]), [])
})
test('overlapping TXT marks render once and can be removed independently', () => {
  const text = 'one two three'
  const first = { page: 1, text: 'one two', start: 0 }
  const second = { page: 1, text: 'two three', start: 4 }
  assert.deepEqual(r.markedRanges(text, 1, [second, first]), [{ start: 0, end: 13 }])
  assert.deepEqual(r.markedRanges(text, 1, [second]), [{ start: 4, end: 13 }])
})
test('narration keeps precise sentence offsets across paragraphs and Unicode', () => {
  const text = '  First. Second!\n\n  📖 A book?  こんにちは。'
  const parts = sentences(text)
  assert.deepEqual(parts.map(p => p.text), ['First.', 'Second!', '📖 A book?', 'こんにちは。'])
  for (const p of parts) assert.equal(text.slice(p.start, p.end), p.text)
  assert.deepEqual(sentences(' \n\t '), [])
})
test('long narration chunks preserve words and emoji', () => {
  const text = 'a'.repeat(159) + '📖' + 'b'.repeat(360)
  const chunks = speechChunks(text)
  assert.equal(chunks.join(''), text)
  assert.ok(chunks.every(chunk => chunk.length <= 160 && !/[\uD800-\uDBFF]$/.test(chunk)))
  const words = 'a pine tree '.repeat(40).trim()
  assert.equal(speechChunks(words).join(' '), words)
})
test('story narration pauses at paragraphs and skips decorative dividers', () => {
  const parts = sentences('She waited. The wind fell.\n\n***\n\n“Is anyone there?”')
  assert.deepEqual(parts.map(p => p.text), ['She waited.', 'The wind fell.', '“Is anyone there?”'])
  assert.deepEqual(parts.map(p => p.paragraph), [false, true, false])
})
