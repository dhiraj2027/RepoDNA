import 'dotenv/config'
import { connect } from './database.js'
import { createApp, log } from './app.js'
import { repositories } from './routes.js'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
const db = connect(process.env.DATABASE_URL)
await db?.$connect()
const temp = db ? undefined : await mkdtemp(join(tmpdir(), 'repodna-'))
const { api, close } = repositories(db, temp)
const port = process.env.REPODNA_E2E === '1' ? 4311 : 4310
const server = createApp(api).listen(port, '127.0.0.1', () =>
  log.info('RepoDNA API listening on ' + port),
)
server.requestTimeout = 30000
for (const signal of ['SIGTERM', 'SIGINT'])
  process.once(signal, () => {
    const drained = close()
    server.close(async () => {
      await drained
      await db?.$disconnect()
      if (temp) await rm(temp, { recursive: true, force: true, maxRetries: 5 })
    })
  })
