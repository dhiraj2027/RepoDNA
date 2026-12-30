import { simulate } from './impact.js'
import { snapshotService } from './snapshots.js'
import { ask, configured, documentation } from './reports.js'
import { Router } from 'express'
import { EventEmitter } from 'node:events'
import { promisify } from 'node:util'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { Worker } from 'node:worker_threads'
import { mkdir, mkdtemp, rename, rm, rmdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { z } from 'zod'
import { problem, log } from './app.js'
import { urlSchema, limits, gitEnv, gitOptions } from './repository/git.js'
import { storage, version } from './repository/store.js'
const run = promisify(execFile)
export function repositories(db, root = resolve('.local/repos')) {
  const store = storage(db),
    router = Router(),
    jobs = new Map(),
    events = new EventEmitter()
  let active,
    running,
    closing = false,
    deleting = false
  const policy = JSON.stringify([limits.files, limits.file, limits.bytes, limits.history])
  const folder = (row) => {
    if (!/^[0-9a-f]{24}$/.test(row.id) || !/^[0-9a-f]{40,64}$/.test(row.revision))
      throw problem(409, 'Invalid cache identity')
    return join(root, row.id, row.revision)
  }
  async function source(row, path) {
    const f = row.analysis.files.find((f) => f.path === path)
    if (!f) throw problem(404, 'Unknown file')
    try {
      return (
        await run('git', [...gitOptions, 'cat-file', 'blob', f.oid], {
          cwd: folder(row),
          env: gitEnv,
          windowsHide: true,
          timeout: 10000,
          maxBuffer: limits.file + 1,
        })
      ).stdout
    } catch {
      throw problem(409, 'Source cache unavailable. Analyze again.')
    }
  }
  const cleanup = (path) =>
    rm(path, { recursive: true, force: true, maxRetries: 5 }).catch(() =>
      log.warn('Cache cleanup failed'),
    )
  // Retain the last known good Git directory until the new analysis is durable.
  async function publish(dir, row, old) {
    const destination = folder(row),
      parent = join(root, row.id)
    const created = await mkdir(parent, { recursive: true })
    const backup = dir + '-previous'
    let prior = false,
      installed = false
    try {
      try {
        await rename(destination, backup)
        prior = true
      } catch (e) {
        if (e.code !== 'ENOENT') throw e
      }
      await rename(dir, destination)
      installed = true
      await store.save(row, old)
    } catch (e) {
      if (installed) await cleanup(destination)
      if (prior) await rename(backup, destination)
      if (created) await rmdir(parent).catch(() => log.warn('Cache directory retained'))
      throw e
    }
    snapshots.forget(row.id)
    if (prior) await cleanup(backup)
    if (old && old.revision !== row.revision) await cleanup(folder(old))
  }
  async function analyze(job) {
    let dir, worker, timer, outcome, drain
    const send = (stage, state = 'running') => {
      job.stage = stage
      job.state = state
      events.emit(job.id, job)
    }
    try {
      const old = await store.get(job.id)
      await mkdir(root, { recursive: true })
      dir = await mkdtemp(join(root, 'import-'))
      const previous =
        old?.version === version && old.analysis.cachePolicy === policy ? old.revision : null
      if (job.cancelled) throw problem(409, 'Analysis cancelled')
      const result = await new Promise((resolve, reject) => {
        worker = new Worker(new URL('./repository/worker.js', import.meta.url), {
          workerData: { url: job.url, dir, previous },
          resourceLimits: { maxOldGenerationSizeMb: 512 },
        })
        const stop = (error) => {
          if (drain) return
          // Allow a pending Git child to close before destroying its worker.
          // Bound the wait in case a synchronous parser cannot process messages.
          if (job.url !== 'demo') {
            drain = new Promise((done) => {
              const timeout = setTimeout(done, 1000)
              worker.once('exit', () => {
                clearTimeout(timeout)
                done()
              })
            })
          }
          worker.postMessage('stop')
          reject(error)
        }
        job.stop = () => stop(problem(409, 'Analysis cancelled'))
        timer = setTimeout(() => stop(problem(408, 'Analysis time limit reached')), limits.ms)

        worker.on('message', (m) => {
          if (m.stage) send(m.stage)
          else if (m.error) reject(problem(422, m.error))
          else resolve(m.result)
        })
        worker.on('error', () =>
          reject(problem(500, 'Analysis worker failed or exceeded memory limits.')),
        )
        worker.on('exit', () => reject(problem(500, 'Analysis worker stopped')))
      })
      clearTimeout(timer)
      delete job.stop
      send('Saving results')
      await snapshots.idle()
      const { cached, ...metadata } = result
      const row = {
        id: job.id,
        url: job.url,
        version,
        ...metadata,
        analysis: cached ? old.analysis : { ...metadata.analysis, cachePolicy: policy },
      }
      await publish(dir, row, old)
      dir = null
      outcome = [result.cached ? 'Revision already analyzed' : 'Analysis completed', 'ready']
    } catch (e) {
      outcome = [
        e.publicMessage || 'Could not save analysis. Check storage.',
        job.cancelled ? 'cancelled' : 'failed',
      ]
    } finally {
      clearTimeout(timer)
      await drain
      await worker?.terminate()
      if (dir)
        await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() =>
          log.warn('Temporary cleanup failed'),
        )
      active = null
      delete job.stop
      send(...outcome)
    }
  }
  router.get('/', async (req, res) => {
    const page = z.coerce
      .number()
      .int()
      .min(1)
      .max(100000000)
      .parse(req.query.page ?? 1)
    res.json(await store.list(page))
  })
  router.post('/', (req, res) => {
    const url = z.object({ url: z.union([z.literal('demo'), urlSchema]) }).parse(req.body).url
    if (closing) throw problem(503, 'Server is shutting down')
    if (active || deleting) throw problem(409, 'Repository operation already running')
    const id = createHash('sha256').update(url).digest('hex').slice(0, 24)
    const job = { id, url, stage: 'Validating repository', state: 'running' }
    active = job
    jobs.delete(id)
    jobs.set(id, job)
    if (jobs.size > 100) jobs.delete(jobs.keys().next().value)
    running = analyze(job)
    res.status(202).json(job)
  })
  router.get('/:id/status', (req, res) => res.json(jobs.get(req.params.id) || { state: 'idle' }))
  router.get('/:id/progress', (req, res) => {
    const { id } = req.params
    if (!jobs.has(id)) throw problem(404, 'Unknown job')
    res.set({ 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' })
    const update = (job) => {
      res.write('data: ' + JSON.stringify(job) + '\n\n')
      if (job.state !== 'running') res.end()
    }
    events.on(id, update)
    res.on('close', () => events.off(id, update))
    update(jobs.get(id))
  })
  const cancel = () => {
    if (active?.state === 'running' && active.stage !== 'Saving results') {
      active.cancelled = true
      active.stop?.()
    }
  }
  router.post('/:id/cancel', (req, res) => {
    if (active?.id !== req.params.id || active.stage === 'Saving results')
      throw problem(409, 'No cancellable analysis')
    cancel()
    res.sendStatus(204)
  })
  router.use('/:id', async (req, res, next) => {
    const row = await store.get(req.params.id)
    if (!row) throw problem(404, 'Repository not found')
    res.locals.row = row
    next()
  })
  router.delete('/:id', async (req, res) => {
    const row = res.locals.row
    if (active || deleting || closing) throw problem(409, 'Wait for analysis to finish')
    if (req.body?.confirm !== row.url) throw problem(400, 'Confirm repository URL')
    folder(row)
    deleting = true
    try {
      await snapshots.idle()
      await store.remove(row.id)
      snapshots.forget(row.id)
      jobs.delete(row.id)
      await cleanup(join(root, row.id))
      res.sendStatus(204)
    } finally {
      deleting = false
    }
  })
  router.get('/:id', (_req, res) => res.json(res.locals.row))
  router.get('/:id/source', async (req, res) =>
    res.json({ text: await source(res.locals.row, req.query.path) }),
  )
  router.post('/:id/simulate', (req, res) => res.json(simulate(res.locals.row.analysis, req.body)))
  const snapshots = snapshotService(db, folder)
  router.get('/:id/history', (_req, res) => res.json(res.locals.row.analysis.history))
  router.get('/:id/commits/:hash', async (req, res) => {
    if (deleting || closing || active?.stage === 'Saving results')
      throw problem(409, 'Repository is changing. Retry shortly.')
    res.json(await snapshots(res.locals.row, req.params.hash))
  })
  for (const key of ['health', 'contributors', 'graph', 'files', 'symbols'])
    router.get('/:id/' + key, (_req, res) => res.json(res.locals.row.analysis[key]))
  router.get('/:id/assistant', (_req, res) => res.json({ configured: configured() }))
  router.post('/:id/assistant', async (req, res) =>
    res.json(await ask(res.locals.row, req.body, source)),
  )
  router.get('/:id/documentation', (_req, res) =>
    res.json({ markdown: documentation(res.locals.row) }),
  )
  const api = Router()
  api.use('/repositories', router)
  async function close() {
    closing = true
    cancel()
    await Promise.all([running, snapshots.idle()])
  }
  return { api, cancel, close }
}
