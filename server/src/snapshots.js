import { Worker } from 'node:worker_threads'
import { version } from './repository/store.js'
import { limits } from './repository/git.js'
import { problem } from './app.js'

async function build(dir, revision, files) {
  const worker = new Worker(new URL('./repository/snapshot.js', import.meta.url), {
    workerData: { dir, revision, files: files.filter((f) => f.imports) },
    resourceLimits: { maxOldGenerationSizeMb: 512 },
  })
  let timer
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(problem(408, 'Snapshot time limit reached')), limits.ms)
      worker.once('message', (m) => (m.error ? reject(problem(422, m.error)) : resolve(m.graph)))
      worker.once('error', reject)
      worker.once('exit', () => reject(problem(500, 'Snapshot worker stopped')))
    })
  } finally {
    clearTimeout(timer)
    await worker.terminate()
  }
}
export function snapshotService(db, folder) {
  const cache = new Map(),
    pending = new Map()
  let tail = Promise.resolve()
  async function read(row, key, id) {
    const where = { repositoryId_revision_version: key }
    const saved = await db?.snapshot.findUnique({ where })
    if (saved) return saved.data
    const data = await build(folder(row), key.revision, row.analysis.files)
    if (db) await db.snapshot.upsert({ where, create: { ...key, data }, update: { data } })
    else {
      cache.set(id, data)
      if (cache.size > 8) cache.delete(cache.keys().next().value)
    }
    return data
  }
  async function get(row, revision) {
    if (!row.analysis.history.commits.some((c) => c.hash === revision))
      throw problem(404, 'Unknown revision')
    if (revision === row.revision) return row.analysis.graph
    const key = { repositoryId: row.id, revision, version },
      id = JSON.stringify(key)
    if (cache.has(id)) return cache.get(id)
    if (pending.has(id)) return pending.get(id)
    if (pending.size >= 4) throw problem(409, 'Snapshot queue full. Retry shortly.')
    // Comparing two uncached revisions must not start competing workers.
    const request = tail.then(() => read(row, key, id)).finally(() => pending.delete(id))
    pending.set(id, request)
    tail = request.then(
      () => undefined,
      () => undefined,
    )
    return request
  }
  get.idle = () => tail
  get.forget = (repositoryId) => {
    for (const key of cache.keys())
      if (JSON.parse(key).repositoryId === repositoryId) cache.delete(key)
  }
  return get
}
