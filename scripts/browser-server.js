import { createServer } from 'vite'
import '../server/src/server.js'

// Run the real server with Playwright's isolated environment and Vite cache.
const vite = await createServer()
await vite.listen()
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => vite.close())
