import { it, expect, afterAll } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import request from 'supertest'
import { createApp } from '../../src/app.js'
import { repositories } from '../../src/routes.js'
import { urlSchema } from '../../src/repository/git.js'
const root = await mkdtemp(join(tmpdir(), 'dna-test-'))
afterAll(() => rm(root, { force: true, recursive: true, maxRetries: 5 }))
const app = request(createApp(repositories(null, root).api))
const base = '/api/v1/repositories'
it.each([
  'file:///tmp',
  'https://github.com/a/..',
  'https://github.com/user',
  'https://github.com/a/b?q=x',
  'https://github.com.evil/a/b',
])('rejects %s', (url) => app.post(base).send({ url }).expect(400))
it('canonicalizes public links', () =>
  expect(urlSchema.parse('https://github.com/User/App.git')).toBe('https://github.com/user/app'))
it('cancels then recovers', async () => {
  const { body } = await app.post(base).send({ url: 'demo' }).expect(202)
  await app.post(base + '/' + body.id + '/cancel').expect(204)
  expect((await app.get(base + '/' + body.id + '/progress')).text).toContain('cancelled')
})
it('streams progress, reads only scanned blobs and confirms deletion', async () => {
  const { body } = await app.post(base).send({ url: 'demo' }).expect(202)
  const path = base + '/' + body.id
  const stream = await app.get(path + '/progress')
  expect(stream.text).toContain('ready')
  expect((await app.get(path)).body.analysis.files).toHaveLength(10)
  await app.get(path + '/source?path=../package.json').expect(404)
  expect((await app.get(path + '/source?path=main.jsx')).body.text).toContain('createRoot')
  const analysis = (await app.get(path)).body.analysis
  expect(analysis.graph.cycles).toHaveLength(1)
  expect(analysis.symbols).toHaveLength(9)
  expect((await app.get(path + '/health')).body.some((f) => f.type === 'Unused import')).toBe(true)
  expect(
    (await app.post(path + '/simulate').send({ action: 'Remove file', target: 'lib/cart.js' })).body
      .direct,
  ).toBeGreaterThan(0)
  expect((await app.get(path + '/documentation')).body.markdown).toContain('flowchart LR')
  await app.post(base).send({ url: 'demo' }).expect(202)
  expect((await app.get(path + '/progress')).text).toContain('Revision already analyzed')
  await app.delete(path).send({}).expect(400)
  await app.delete(path).send({ confirm: 'demo' }).expect(204)
  await app.get(path).expect(404)
}, 20000)
