import { expect, it } from 'vitest'
import { analyze } from '../../src/parser/analyze.js'
import { simulate } from '../../src/impact.js'
function fixture(source) {
  const texts = { 'lib.js': 'export function task(){}; export class Store{}', 'use.js': source }
  return analyze({
    texts,
    files: Object.keys(texts).map((path) => ({ path, supported: true })),
    warnings: [],
  })
}
it('links constructor calls and constant computed namespace members', () => {
  const { files, symbols } = fixture(
    "import * as api from './lib';new api.Store();api['task']();api[unknown]()",
  )
  expect(files[1].calls.map((c) => c.to)).toEqual([symbols[1].id, symbols[0].id, undefined])
})
it('follows lexical callbacks through a local function without crossing a shadowed parameter', () => {
  const data = fixture(
    "import {task} from './lib';function inner(){task()}export function outer(){queue(inner)}function other(inner){queue(inner)}",
  )
  const report = simulate(data, { action: 'Remove export', target: data.symbols[0].id })
  expect(report.affected.find((r) => r.id === data.symbols[3].id)).toMatchObject({
    kind: 'reference',
    distance: 2,
  })
  expect(report.affected.map((r) => r.id)).not.toContain(data.symbols[4].id)
})
it('tracks a static namespace member passed by value as a reference and not a call', () => {
  const { files, symbols } = fixture("import * as api from './lib';function run(){queue(api.task)}")
  expect(files[1].references).toMatchObject([
    { to: symbols[0].id, from: symbols[2].id, kind: 'reference' },
  ])
  expect(files[1].calls.map((c) => c.to)).not.toContain(symbols[0].id)
})
it('prefers static evidence even when a later dynamic import has the same endpoints', () => {
  const data = fixture("import './lib'\nimport('./lib')")
  const report = simulate(data, { action: 'Remove file', target: 'lib.js' })
  expect(report.affected).toMatchObject([{ kind: 'import', line: 1, inferred: false }])
})
