import 'dotenv/config'
import { connect } from './database.js'
import { createApp, log } from './app.js'
const db = connect(process.env.DATABASE_URL)
await db?.$connect()
const server = createApp().listen(4310, '127.0.0.1', () =>
  log.info('RepoDNA API listening on 4310'),
)
server.requestTimeout = 30000
for (const signal of ['SIGTERM', 'SIGINT'])
  process.once(signal, () => {
    server.close(async () => {
      await db?.$disconnect()
    })
  })
