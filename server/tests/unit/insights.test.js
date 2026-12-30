import { it, expect } from 'vitest'
import { insights } from '../../src/insights.js'
import { analyze } from '../../src/parser/analyze.js'
it('reports evidence, complexity, concentration and churn', () => {
  const path = 'lib/a.js',
    texts = {
      [path]:
        "import {foo} from './missing';import './a'; export function work(){" +
        'if(x)y();'.repeat(10) +
        '}',
    }
  const analysis = analyze({ files: [{ path, supported: true }], texts, warnings: [] })
  const history = { commits: ['Ana', 'Bo', 'Ana'].map((author) => ({ author, files: [{ path }] })) }
  const result = insights({ ...analysis, history })
  expect(result.health.map((h) => h.type)).toEqual(
    expect.arrayContaining([
      'Circular dependency',
      'Unresolved import',
      'Unused import',
      'High complexity',
      'Complex hotspot',
      'Potentially unused export',
    ]),
  )
  expect(result.concentration[0].share).toBe(67)
  expect(result.churn).toEqual([[path, 3]])
  expect(result.contributors[0].count).toBe(2)
})
