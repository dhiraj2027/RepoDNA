import { it, expect } from 'vitest'
import { mkdtemp, rm, readdir, rename } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import request from 'supertest'
import { createApp } from '../../src/app.js'
import { repositories } from '../../src/routes.js'
import { limits } from '../../src/repository/git.js'
const base = '/api/v1/repositories'
async function harness(db, run) {
  const root = await mkdtemp(join(tmpdir(), 'qa-jobs-'))
  try {
    const service = repositories(db, root)
    const app = request(createApp(service.api))
    async function start() {
      const { body } = await app.post(base).send({ url: 'demo' }).expect(202)
      const path = base + '/' + body.id
      const stream = await app.get(path + '/progress')
      return { path, id: body.id, stream: stream.text }
    }
    await run({ app, root, start, service })
  } finally {
    await rm(root, { force: true, recursive: true, maxRetries: 5 })
  }
}
it(
  'rolls back a failed cache publication and permits immediate retry',
  () =>
    harness(
      {
        repository: {
          findUnique: async () => null,
          upsert: async function () {
            if (!this.tried) {
              this.tried = true
              throw Error('private database details')
            }
          },
        },
      },
      async ({ root, start }) => {
        const first = await start()
        expect(first.stream).toContain('failed')
        expect(first.stream).not.toContain('private database details')
        expect(await readdir(root)).toEqual([])
        expect((await start()).stream).toContain('ready')
      },
    ),
  30000,
)
it(
  'repairs missing source objects when reanalyzing the same SHA',
  () =>
    harness(null, async ({ app, root, start }) => {
      const { path, id } = await start()
      const row = (await app.get(path)).body
      const cache = join(root, id, row.revision, '.git')
      await rename(join(cache, 'objects'), join(cache, 'lost'))
      await app.get(path + '/source?path=main.jsx').expect(409)
      expect((await start()).stream).toContain('ready')
      await app.get(path + '/source?path=main.jsx').expect(200)
    }),
  30000,
)
it(
  'releases the worker slot and files after deadline expiry',
  () =>
    harness(null, async ({ start, root }) => {
      const old = limits.ms
      try {
        limits.ms = 5
        expect((await start()).stream).toContain('time limit')
        expect(await readdir(root)).toEqual([])
      } finally {
        limits.ms = old
      }
      expect((await start()).stream).toContain('ready')
    }),
  30000,
)
it(
  'drains active work on shutdown and rejects new work',
  () =>
    harness(null, async ({ service, app, root }) => {
      await app.post(base).send({ url: 'demo' }).expect(202)
      await service.close()
      expect(await readdir(root)).toEqual([])
      await app.post(base).send({ url: 'demo' }).expect(503)
    }),
  10000,
)
