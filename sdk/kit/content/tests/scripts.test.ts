import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { cut, features, sourceFile } from '../scripts/trim.mjs'

test('trim removes a feature and leaves the rest', () => {
  const text = 'a\n// kit:mux\nb\n// /kit:mux\nc\n      {/* kit:mux */}\nd\n      {/* /kit:mux */}\n// kit:muxer\n'
  assert.equal(cut(text, 'mux'), 'a\nc\n// kit:muxer\n')
  for (const [open, close] of [
    ['# ', ''],
    ['<!-- ', ' -->'],
    ['{# ', ' #}'],
    ['{{/* ', ' */}}'],
    ['{{-- ', ' --}}'],
  ])
    assert.equal(cut(`a\n  ${open}kit:mux${close}\nb\n  ${open}/kit:mux${close}\nc`, 'mux'), 'a\nc')
  assert.throws(() => cut('// kit:mux\na', 'mux'))
})

test('every marker belongs to a feature and is closed', () => {
  const visit = (folder: string): string[] =>
    readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory()
        ? visit(join(folder, entry.name))
        : sourceFile.test(entry.name)
          ? [join(folder, entry.name)]
          : [],
    )
  // A platform has only some of these folders.
  const folders = ['src', 'sanity', 'app', 'config', 'internal', 'resources', 'routes', 'templates']
  for (const file of folders.filter(existsSync).flatMap(visit)) {
    const text = readFileSync(file, 'utf8')
    for (const [, name] of text.matchAll(/(?:\/\/|#|\/\*|<!--|\{\{--) kit:(\w+)/g)) {
      assert.ok(Object.hasOwn(features, name), `${file}: kit:${name}`)
      cut(text, name)
    }
  }
})
