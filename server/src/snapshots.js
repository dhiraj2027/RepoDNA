import { Worker } from 'node:worker_threads'
import { version } from './repository/store.js'
import { limits } from './repository/git.js'
import { problem } from './app.js'
export function snapshotService(db, folder) {
  const cache = new Map()
  let active = false
  return async (row, revision) => {
    if (!row.analysis.history.commits.some((c) => c.hash === revision))
      throw problem(404, 'Unknown revision')
    if (revision === row.revision) return row.analysis.graph
    const key = { repositoryId: row.id, revision, version }
    const id = JSON.stringify(key)
    if (cache.has(id)) return cache.get(id)
    const saved = await db?.snapshot.findUnique({ where: { repositoryId_revision_version: key } })
    if (saved) return saved.data
    if (active) throw problem(409, 'A snapshot is loading. Retry shortly.')
    active = true
    try {
      const data = await new Promise((resolve, reject) => {
        const worker = new Worker(new URL('./repository/snapshot.js', import.meta.url), {
          workerData: { dir: folder(row), revision, files: row.analysis.files },
          resourceLimits: { maxOldGenerationSizeMb: 512 },
        })
        const timer = setTimeout(() => worker.terminate(), limits.ms)
        worker.on('message', (m) => (m.error ? reject(problem(422, m.error)) : resolve(m.graph)))
        worker.on('error', reject)
        worker.on('exit', () => {
          clearTimeout(timer)
          reject(problem(408, 'Snapshot worker stopped'))
        })
      })
      if (db)
        await db.snapshot.upsert({
          where: { repositoryId_revision_version: key },
          create: { ...key, data },
          update: { data },
        })
      else {
        cache.set(id, data)
        if (cache.size > 8) cache.delete(cache.keys().next().value)
      }
      return data
    } finally {
      active = false
    }
  }
}
