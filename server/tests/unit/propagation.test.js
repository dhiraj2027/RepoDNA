import { expect, it } from 'vitest'
import { analyze } from '../../src/parser/analyze.js'
import { simulate } from '../../src/impact.js'
function fixture(texts) {
  return analyze({
    texts,
    files: Object.keys(texts).map((path) => ({ path, supported: true })),
    warnings: [],
  })
}
it('keeps named consumers separate through a barrel and traces value references', () => {
  const data = fixture({
    'base.js': 'export function changed(){}; export function unrelated(){}',
    'barrel.js': "export * from './base'",
    'consumer.js': "import {changed as cb} from './barrel'; export function use(){ schedule(cb) }",
    'other.js': "import {unrelated} from './barrel'; unrelated()",
    'top.js': "import {use} from './consumer';use()",
  })
  const report = simulate(data, { action: 'Remove export', target: data.symbols[0].id })
  expect(report.affected.map((a) => a.id)).not.toContain('other.js')
  expect(report.affected.map((a) => a.id)).toContain('barrel.js')
  expect(report.affected.find((a) => a.id === data.symbols[2].id)).toMatchObject({
    distance: 1,
    file: 'consumer.js',
  })
  expect(report.affected.find((a) => a.id === 'top.js')).toMatchObject({ distance: 2 })
})
it('does not report internal or unrelated consumers of an exported name', () => {
  const data = fixture({
    'a.js': 'export function run(){};export function internal(){run()}',
    'b.js': "import {run} from './a'; export function main(){run()};export function spare(){}",
    'c.js': "import {spare} from './b';spare()",
  })
  const result = simulate(data, {
    action: 'Rename export',
    target: data.symbols[0].id,
    proposal: 'execute',
  })
  expect(result.affected.map((a) => a.id).sort()).toEqual(['b.js', data.symbols[2].id].sort())
})
it('does not count declarations inside a removed file through a circular call path', () => {
  const data = fixture({
    'a.js': "import {b} from './b';export function a(){b()}",
    'b.js': "import {a} from './a';export function b(){a()}",
  })
  const result = simulate(data, { action: 'Remove file', target: 'a.js' })
  expect(result.affected.map((a) => a.id).sort()).toEqual(['b.js', data.symbols[1].id].sort())
})
it('propagates uncertainty down the full dynamic path', () => {
  const data = fixture({
    'a.js': "import('./b')",
    'b.js': 'export default 1',
    'c.js': "import './a'",
  })
  const report = simulate(data, { action: 'Remove file', target: 'b.js' })
  expect(report.uncertain).toBe(2)
})
it('resolves a destructured CommonJS import without a call', () => {
  const data = fixture({
    'base.js': 'exports.run=()=>1',
    'b.js': "const {run: local}=require('./base');",
  })
  expect(simulate(data, { action: 'Remove export', target: data.symbols[0].id }).direct).toBe(1)
})
