import { it, expect } from 'vitest'
import { analyze } from '../../src/parser/analyze.js'
const read = (texts) =>
  analyze({
    texts,
    files: Object.keys(texts).map((path) => ({ path, supported: !path.endsWith('json') })),
    warnings: [],
  })
it('resolves imports, barrels, default exports, JSX and aliases', () => {
  const { files, symbols, warnings } = read({
    'app.jsx':
      "import {run as go} from '@/lib';import View from './View'; function App(){ go(); return <View/> }",
    'View.jsx': 'export default function View(){return <div/>}',
    'src/lib/index.mjs': "export {start as run} from './start.js'",
    'src/lib/start.js': 'export const start=(value)=>value',
    'jsconfig.json': '{"compilerOptions":{"paths":{"@/*":["src/*"]}}}',
  })
  expect(warnings).toEqual([])
  expect(files[0].calls.map((c) => c.to)).toEqual([symbols[2].id, symbols[1].id])
  expect(symbols[2].params).toEqual(['value'])
  expect(symbols[0].type).toBe('component')
})
it('preserves lexical bindings and line numbers', () => {
  const f = read({
    'a.js':
      'function a(){ f(); function f(){} }\nfunction b(){function f(){} f()}\nclass X { run(){} }',
  }).files[0]
  expect(f.calls.map((c) => c.to)).toEqual([f.symbols[1].id, f.symbols[3].id])
  expect(f.calls[1].line).toBe(2)
  expect(f.symbols.at(-1).type).toBe('method')
})
it('handles CommonJS, dynamic modules, unresolved imports and malformed files', () => {
  const { files, warnings } = read({
    'x.cjs': "const m=require('./m');m.run();import('react');import(x);require('./bad')",
    'm.cjs': 'const run=function(){}; module.exports={run}; exports.work=run',
    'err.js': 'function {',
  })
  expect(warnings).toHaveLength(1)
  expect(files[0].calls[0].to).toBe(files[1].symbols[0].id)
  expect(files[0].imports.map((i) => i.category)).toEqual([
    'internal',
    'external',
    'dynamic',
    'unresolved',
  ])
})
it('resolves wildcard and namespace references across cycles', () => {
  const { files } = read({
    'a.js': "export * from './b';export function fn(){if(true)return 1}",
    'b.js': "export * from './a'",
    'c.js': "import * as api from './b';api.fn();api.other()",
  })
  expect(files[2].calls[0].to).toBe(files[0].symbols[0].id)
  expect(files[2].calls[1].to).toBeUndefined()
})
