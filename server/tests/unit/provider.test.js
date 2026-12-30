import { it, expect, vi, afterEach } from 'vitest'
import { ask, configured, documentation } from '../../src/reports.js'
import { analyze } from '../../src/parser/analyze.js'
const files = [
  { path: 'a.js', supported: true },
  { path: 'broken.js', supported: true },
]
const texts = { 'a.js': '// intro\rexport function example(){}', 'broken.js': 'function {' }
const analysis = analyze({ texts, files, warnings: [] })
const row = {
  url: 'demo',
  revision: 'abc',
  branch: 'main',
  description: 'Example',
  analysis: { ...analysis, history: { commits: [] }, health: [], contributors: [] },
}
const source = vi.fn(async (_, file) => texts[file])
const body = { question: 'example', consent: true }
afterEach(() => vi.unstubAllEnvs())
it('disables blank credentials before reading any source', async () => {
  vi.stubEnv('GEMINI_API_KEY', '  ')
  vi.stubEnv('GEMINI_MODEL', ' ')
  expect(configured()).toBe(false)
  await expect(ask(row, body, source)).rejects.toMatchObject({ status: 503 })
  expect(source).not.toHaveBeenCalled()
})
it('does not pass empty model answers or leak provider errors', async () => {
  await expect(ask(row, body, source, async () => '  ')).rejects.toMatchObject({ status: 502 })
  await expect(
    ask(row, body, source, async () => {
      throw null
    }),
  ).rejects.toMatchObject({ status: 502 })
})
it('preserves correct source line excerpts and rejects false citations', async () => {
  const provider = vi.fn(async () => 'text [1] [20]')
  const answer = await ask(row, body, source, provider)
  expect(provider.mock.calls[0][1][0].snippet).toContain('function example')
  expect(answer.answer).toBe('text [1] [unverified]')
})
it('labels unparsed modules in local documentation', () => {
  const md = documentation(row)
  expect(md).not.toContain('undefined imports')
  expect(md).toMatch(/broken.js.*parse/i)
})
