import { it, expect, vi } from 'vitest'
import { analyze } from '../../src/parser/analyze.js'
import { ask, documentation } from '../../src/reports.js'
const analysis = analyze({
  files: [{ path: 'a.js', supported: true }],
  warnings: [],
  texts: { 'a.js': 'export function foo(){}' },
})
const row = {
  url: 'demo',
  analysis: { ...analysis, contributors: [], history: { commits: [] }, health: [] },
}
const source = vi.fn(async () => 'a'.repeat(10000))
const body = { question: 'foo', consent: true }
it('requires consent before source access', async () => {
  await expect(ask(row, { ...body, consent: false }, source)).rejects.toThrow(/consent/)
  expect(source).not.toHaveBeenCalled()
})
it('bounds evidence and limits displayed citations to indexed paths', async () => {
  const provider = vi.fn(async () => 'See [1], [9]')
  const answer = await ask(row, body, source, provider)
  expect(provider.mock.calls[0][1][0].snippet.length).toBe(1000)
  expect(answer.answer).toContain('[unverified]')
  expect(answer.references).toEqual([{ ref: 1, path: 'a.js', line: 1 }])
  await expect(
    ask(row, body, source, async () => {
      throw { status: 429 }
    }),
  ).rejects.toThrow(/limit/)
})
it('generates local markdown', () => expect(documentation(row)).toContain('function foo at a.js:1'))
