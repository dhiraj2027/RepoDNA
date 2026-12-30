import { it, expect } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fixture, scan } from '../../src/repository/git.js'
import { history } from '../../src/history.js'
import { analyze } from '../../src/parser/analyze.js'
import { snapshotService } from '../../src/snapshots.js'
import { compare } from '../../../shared/compare.js'
it('tracks renames, deletions and changes without touching HEAD', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'timeline-'))
  try {
    fixture(dir)
    const { commits, limited } = await history(dir, 2)
    expect(limited).toBe(true)
    expect(commits[0].message).toMatch(/Render/)
    expect(commits[1].files.map((f) => f.status)).toEqual(expect.arrayContaining(['A', 'D', 'R']))
    expect(commits[1].insertions).toBeGreaterThan(0)
    const revision = commits[0].hash
    const row = {
      revision,
      id: 'test',
      analysis: { ...analyze(scan(dir, revision)), history: { commits } },
    }
    const get = snapshotService(null, () => dir)
    const latest = await get(row, revision)
    const old = await get(row, commits[1].hash)
    expect(compare(old, latest).added.edges.length).toBeGreaterThan(0)
    expect(compare(latest, old).removed.nodes.some((n) => n.id === 'main.jsx')).toBe(true)
    expect(await get(row, commits[1].hash)).toBe(old)
    await expect(get(row, 'HEAD~1')).rejects.toThrow()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}, 30000)
