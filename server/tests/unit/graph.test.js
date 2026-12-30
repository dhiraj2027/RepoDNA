import { it, expect } from 'vitest'
import {
  adjacency,
  components,
  bfs,
  dfs,
  topological,
  pathTo,
  buildGraph,
} from '../../../shared/graph.js'
const make = (links) =>
  adjacency(
    ['a', 'b', 'c', 'd', 'e'],
    links.map(([from, to]) => ({ from, to })),
  )
it('finds the shortest path, reverse dependents and unreachable nodes', () => {
  const { forward, reverse } = make(['ab', 'ac', 'bc', 'cd', 'ac'])
  expect(forward.get('a').size).toBe(2)
  expect(pathTo(bfs(forward, 'a'), 'd')).toEqual(['a', 'c', 'd'])
  expect(pathTo(bfs(reverse, 'd'), 'a')).toEqual(['d', 'c', 'a'])
  expect(pathTo(bfs(forward, 'e'), 'a')).toEqual([])
  expect(bfs(forward, 'x').distance.size).toBe(0)
  expect(dfs(forward, 'a').at(-1)).toBe('a')
})
it('partitions cycles and orders DAGs', () => {
  const g = make(['ab', 'bc', 'ca', 'bd', 'de', 'ed'])
  expect(components(g).map((a) => a.sort())).toEqual([
    ['a', 'b', 'c'],
    ['d', 'e'],
  ])
  expect(topological(g)).toBeNull()
  expect(topological(make(['ab', 'bc', 'cd', 'de']))).toEqual(['a', 'b', 'c', 'd', 'e'])
})
it('traverses 30000 nodes iteratively', () => {
  const ids = Array.from({ length: 30000 }, (_, i) => i)
  const g = adjacency(
    ids,
    ids.slice(1).map((to) => ({ from: to - 1, to })),
  )
  expect(components(g)).toHaveLength(ids.length)
  expect(bfs(g.forward, 0).distance.get(29999)).toBe(29999)
})
it('deduplicates edges while keeping source evidence', () => {
  const graph = buildGraph({
    files: [
      {
        path: 'a',
        imports: [{ category: 'external', target: 'pkg:x' }],
        calls: [1, 2].map((line) => ({ from: 'f', to: 'f', line, kind: 'call' })),
      },
      { path: 'b' },
    ],
    symbols: [{ id: 'f' }],
  })
  expect(graph.cycles).toEqual([['f']])
  expect(graph.edges[1].lines).toEqual([1, 2])
  expect(graph.nodes[0].outgoing).toBe(1)
})
