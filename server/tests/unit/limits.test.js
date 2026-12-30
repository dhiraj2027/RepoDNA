import { it, expect, vi, afterEach } from 'vitest'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { git, scan, limits, retrieve } from '../../src/repository/git.js'
afterEach(() => vi.unstubAllGlobals())
it.each([
  [404, 'unavailable'],
  [403, 'limit'],
  [200, 'size'],
])('handles metadata status %s safely', async (status, message) => {
  vi.stubGlobal(
    'fetch',
    async () =>
      new Response(JSON.stringify({ full_name: 'test/app', size: limits.bytes }), { status }),
  )
  await expect(retrieve(null, 'https://github.com/test/app')).rejects.toThrow(message)
})
it('checks empty, unsupported, binary, oversized and excessive tracked files', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'limits-'))
  try {
    git(dir, ['init'])
    const commit = () => {
      git(dir, ['add', '--all'])
      git(dir, [
        '-c',
        'user.name=Test',
        '-c',
        'user.email=demo@example.invalid',
        'commit',
        '--allow-empty',
        '-m',
        'test',
      ])
    }
    commit()
    expect(() => scan(dir, 'HEAD')).toThrow(/Empty/)
    await writeFile(join(dir, 'x.md'), '# docs')
    await writeFile(join(dir, 'data.js'), '\0binary')
    commit()
    expect(() => scan(dir, 'HEAD')).toThrow(/No supported/)
    await writeFile(join(dir, 'x.js'), 'export default 1')
    commit()
    for (const key of ['bytes', 'file', 'files'])
      expect(() => scan(dir, 'HEAD', { ...limits, [key]: 1 })).toThrow(/limit/)
    expect(scan(dir, 'HEAD').files).toHaveLength(2)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}, 20000)
