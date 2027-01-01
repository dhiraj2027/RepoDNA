import { it, expect } from 'vitest'
import { fileEvolution } from '../../../shared/compare.js'
const commits = [
  { files: [{ status: 'A', path: 'new.js' }] },
  { files: [{ status: 'D', path: 'new.js' }] },
  { files: [{ status: 'R', path: 'new.js', oldPath: 'middle.js' }] },
  { files: [{ status: 'M', path: 'middle.js' }] },
  { files: [{ status: 'R', path: 'middle.js', oldPath: 'old.js' }] },
  { files: [{ status: 'A', path: 'old.js' }] },
  { files: [{ status: 'D', path: 'old.js' }] },
]
it('follows renames both ways and stops at a deleted and reused path', () => {
  const before = structuredClone(commits)
  for (const index of [1, 2, 3, 4, 5]) {
    const rows = fileEvolution(commits, index, commits[index].files[0].path)
    expect(rows.map((r) => r.index)).toEqual([1, 2, 3, 4, 5])
    expect(rows.map((r) => r.file.status)).toEqual(['D', 'R', 'M', 'R', 'A'])
  }
  expect(fileEvolution(commits, 0, 'new.js')).toHaveLength(1)
  expect(commits).toEqual(before)
})
it('skips unrelated commits, honors shallow windows and ignores missing anchors', () => {
  const window = [commits[2], { files: [] }, commits[3]]
  expect(fileEvolution(window, 0, 'new.js').map((r) => r.index)).toEqual([0, 2])
  expect(fileEvolution(window, 0, 'other.js')).toEqual([])
  expect(fileEvolution(window, -1, 'new.js')).toEqual([])
})
