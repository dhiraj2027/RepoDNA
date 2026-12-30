import { beforeAll, afterAll, it, expect } from 'vitest'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { git, scan } from '../../src/repository/git.js'
import { analyze } from '../../src/parser/analyze.js'
import { snapshotService } from '../../src/snapshots.js'
import { history } from '../../src/history.js'
const dir = await mkdtemp(join(tmpdir(), 'review-'))
const commit = (msg) => {
  git(dir, ['add', '--all'])
  git(dir, [
    '-c',
    'user.name=QA',
    '-c',
    'user.email=test@example.invalid',
    'commit',
    '--allow-empty',
    '-m',
    msg,
  ])
}
let row, hashes
beforeAll(async () => {
  git(dir, ['init', '-b', 'main'])
  commit('empty')
  await writeFile(join(dir, 'clock.json'), '{}')
  commit('metadata only')
  await writeFile(join(dir, 'a.js'), "import {run} from './lib';run()")
  await writeFile(join(dir, 'lib.js'), 'export function run(){}')
  commit('old')
  await writeFile(join(dir, 'lib.js'), 'export function changed(){}')
  await writeFile(join(dir, 'unicode.js'), "const message='�'\rfunction two(){}")
  commit('current')
  const log = await history(dir)
  hashes = log.commits.map((c) => c.hash)
  row = {
    id: 'fixture',
    revision: hashes[0],
    analysis: { ...analyze(scan(dir, 'HEAD')), history: log },
  }
}, 20000)
afterAll(() => rm(dir, { recursive: true, force: true, maxRetries: 5 }))
it('keeps non-lock JSON, valid UTF-8 and CR-only line counts', () => {
  const names = row.analysis.files.map((f) => f.path)
  expect(names).toContain('clock.json')
  expect(row.analysis.files.find((f) => f.path === 'unicode.js')?.lines).toBe(2)
})
it('renders early non-JS and empty revisions without accepting unsupported imports', async () => {
  const get = snapshotService(null, () => dir)
  expect((await get(row, hashes[2])).nodes.map((n) => n.id)).toEqual(['clock.json'])
  expect((await get(row, hashes[3])).nodes).toEqual([])
  expect(() => scan(dir, hashes[2])).toThrow()
})
it('coalesces concurrent requests and re-resolves identical importers against older exports', async () => {
  const get = snapshotService(null, () => dir)
  const pair = await Promise.allSettled([get(row, hashes[1]), get(row, hashes[1])])
  expect(pair.map((p) => p.status)).toEqual(['fulfilled', 'fulfilled'])
  expect(pair[0].value).toEqual(analyze(scan(dir, hashes[1])).graph)
  expect(pair[0].value.edges.some((e) => e.kind === 'call')).toBe(true)
  expect(row.analysis.graph.edges.some((e) => e.kind === 'call')).toBe(false)
  expect(git(dir, ['rev-parse', 'HEAD']).toString().trim()).toBe(hashes[0])
})
