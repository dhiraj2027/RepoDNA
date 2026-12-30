import { it, expect } from 'vitest'
import request from 'supertest'
import { createApp } from '../../src/app.js'
it('serves loopback only', async () => {
  const app = createApp()
  expect((await request(app).get('/api/v1/health')).body.status).toBe('ok')
  await request(app).get('/').set('Host', 'foreign.test').expect(403)
  await request(app).get('/no').expect(404)
})
