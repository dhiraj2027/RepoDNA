import { analyze } from '../server/src/parser/analyze.js'
import { simulate } from '../server/src/impact.js'
for (const size of [20, 500]) {
  const texts = Object.fromEntries(
    Array.from({ length: size }, (_, i) => [
      i + '.js',
      i
        ? "import {work as next} from './" +
          (i - 1) +
          "'; export function work(x){return x?next(x-1):0}"
        : 'export function work(x){return x}',
    ]),
  )
  const files = Object.keys(texts).map((path) => ({ path, supported: true }))
  const start = performance.now()
  const data = analyze({ files, texts, warnings: [] })
  const parsed = performance.now()
  const result = simulate(data, { action: 'Remove file', target: '0.js' })
  console.log({
    size,
    nodes: data.graph.nodes.length,
    edges: data.graph.edges.length,
    analyzeMs: (parsed - start).toFixed(1),
    simulationMs: (performance.now() - parsed).toFixed(1),
    affected: result.affected.length,
  })
}
