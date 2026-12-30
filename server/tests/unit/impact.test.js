import { it, expect } from 'vitest'
import { simulate } from '../../src/impact.js'
import { analyze } from '../../src/parser/analyze.js'
const texts = {
  'a.js': "import './b';export function read(){}",
  'b.js': "import {read} from './a';export function render(){read()}",
  'c.test.js': "import {render} from './b';render();import('lib');import('./missing')",
  'd.js': "import {read} from './a'",
}
it('checks signature arity, name collisions and package consumers', () => {
  const texts = {
    'f.js': 'export const run=()=>0;export const used=1',
    'c.cjs': "const {run:go}=require('./f');const dep=require('dep');function test(){dep();go(1)}",
  }
  const facts = analyze({
    files: Object.keys(texts).map((path) => ({ path, supported: true })),
    texts,
    warnings: [],
  })
  const target = facts.symbols[0].id
  expect(
    simulate(facts, { action: 'Change signature', target, proposal: 'x,y' }).checks,
  ).toHaveLength(1)
  expect(() => simulate(facts, { action: 'Rename export', target, proposal: 'used' })).toThrow(
    /already/,
  )
  expect(simulate(facts, { action: 'Remove dependency', target: 'pkg:dep' }).direct).toBe(2)
})
const data = analyze({
  files: Object.keys(texts).map((path) => ({ path, supported: true })),
  texts,
  warnings: [],
})
it.each(['Remove export', 'Rename export', 'Change signature'])('traces %s', (action) => {
  const target = data.symbols[0].id
  const report = simulate(data, { action, target, proposal: 'value' })
  expect(report.affected.find((a) => a.id === 'c.test.js')).toMatchObject({
    distance: 2,
    test: true,
  })
  expect(report.affected.some((a) => a.id === data.symbols[1].id)).toBe(true)
  expect(report.affected.some((a) => a.id === 'd.js')).toBe(true)
})
it('does not mutate graphs or loop across cycles', () => {
  const original = structuredClone(data)
  const change = { action: 'Remove file', target: 'a.js' }
  const first = simulate(data, change)
  expect(first.direct).toBe(3)
  expect(first.indirect).toBe(1)
  expect(simulate(data, change)).toEqual(first)
  expect(data).toEqual(original)
})
it('flags uncertain dynamic package references and rejects invalid changes', () => {
  expect(simulate(data, { action: 'Remove dependency', target: 'pkg:lib' }).uncertain).toBe(1)
  expect(() => simulate(data, { action: 'Rename export', target: data.symbols[0].id })).toThrow()
  expect(() => simulate(data, { action: 'Remove file', target: 'missing' })).toThrow()
})
