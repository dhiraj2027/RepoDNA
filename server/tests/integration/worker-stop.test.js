import { it, expect, vi } from 'vitest'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import request from 'supertest'
import { createApp } from '../../src/app.js'
import { repositories } from '../../src/routes.js'

// No network or Git process. Model a worker waiting for its child process to close.
const { events, started } = vi.hoisted(() => ({ events: [], started: Promise.withResolvers() }))
vi.mock('node:worker_threads', async (original) => {
  const { EventEmitter } = await import('node:events')
  return {
    ...(await original()),
    Worker: class extends EventEmitter {
      constructor() {
        super()
        queueMicrotask(() => {
          this.emit('message', { stage: 'Retrieving repository' })
          started.resolve()
        })
      }
      postMessage(value) {
        events.push(value)
        setTimeout(() => {
          events.push('child closed')
          this.emit('exit', 0)
        }, 30)
      }
      async terminate() {
        events.push('terminate')
      }
    },
  }
})
it('lets the retrieval worker close Git before termination and cleanup', async () => {
  const root = await mkdtemp(join(tmpdir(), 'qa-stop-'))
  const service = repositories(null, root)
  try {
    const app = request(createApp(service.api))
    const base = '/api/v1/repositories'
    const { body } = await app
      .post(base)
      .send({ url: 'https://github.com/example/fixture' })
      .expect(202)
    await started.promise
    await app.post(base + '/' + body.id + '/cancel').expect(204)
    const result = await app.get(base + '/' + body.id + '/progress').expect(200)
    expect(result.text).toContain('cancelled')
    expect(events).toEqual(['stop', 'child closed', 'terminate'])
    expect(await readdir(root)).toEqual([])
  } finally {
    await service.close()
    await rm(root, { recursive: true, force: true })
  }
})
