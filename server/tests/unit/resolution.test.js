import { it, expect } from 'vitest'
import { analyze } from '../../src/parser/analyze.js'
function read(texts) {
  return analyze({
    texts,
    files: Object.keys(texts).map((path) => ({ path, supported: path.endsWith('js') })),
    warnings: [],
  })
}
it('prefers exact aliases, then the longest wildcard, and normalizes folder paths', () => {
  const { files } = read({
    'main.js': "import 'app/view';import 'app/ui/button';import './lib/';import '.'",
    'jsconfig.json': JSON.stringify({
      compilerOptions: {
        paths: { 'app/*': ['wrong/*'], 'app/view': ['right'], 'app/ui/*': ['widgets/*'] },
      },
    }),
    'wrong/view.js': '',
    'wrong/ui/button.js': '',
    'right.js': '',
    'widgets/button.js': '',
    'lib/index.js': '',
    'index.js': '',
  })
  expect(files[0].imports.map((i) => i.target)).toEqual([
    'right.js',
    'widgets/button.js',
    'lib/index.js',
    'index.js',
  ])
})
it('does not invent a call for conflicting star exports, including a cyclic barrel', () => {
  const { files } = read({
    'a.js': "export * from './b';export * from './left';export * from './right'",
    'b.js': "export * from './a'",
    'left.js': 'export function go(){}',
    'right.js': 'export function go(){}',
    'use.js': "import {go} from './a';go()",
  })
  expect(files.at(-1).calls[0].to).toBeUndefined()
})
it('resolves static template specifiers and optional calls but rejects shadowed require', () => {
  const { files, symbols } = read({
    'lib.js': 'export const go=()=>1',
    'main.js':
      "import {go} from './lib';go?.();import(`./lib`);function wrap(require){require('x')}",
  })
  expect(files[1].imports.map((i) => i.target)).toEqual(['lib.js', 'lib.js'])
  expect(files[1].calls[0].to).toBe(symbols[0].id)
})
it('resolves whitespace in CommonJS assignments and keeps numeric method names as strings', () => {
  const { files, symbols } = read({
    'lib.js': 'module . exports . go = function(){}; class X{ 12(){} }',
    'main.js': "const {go}=require('./lib'); go()",
  })
  expect(files[1].calls[0].to).toBe(symbols[0].id)
  expect(symbols.at(-1).name).toBe('12')
})
it('separates package and tracked file IDs even if their labels collide', () => {
  const { graph } = read({
    'pkg:thing.js': '',
    'main.js': "import 'thing.js';import './pkg:thing.js'",
  })
  expect(new Set(graph.nodes.map((n) => n.id)).size).toBe(3)
  expect(graph.edges.length).toBe(2)
})
it('preserves an unambiguous diamond and ignores reassigned exports', () => {
  const { files } = read({
    'a.js': "export * from './b';export * from './c'",
    'b.js': "export * from './fn'",
    'c.js': "export * from './fn'",
    'fn.js': 'export function go(){};export let change=()=>1;change=()=>2',
    'use.js': "import {go,change} from './a';go();change()",
  })
  expect(files.at(-1).calls.map((c) => c.to)).toEqual([files[3].symbols[0].id, undefined])
})
