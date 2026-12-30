import { simulate } from './impact.js'
import { snapshotService } from './snapshots.js'
import { ask, configured, documentation } from './reports.js'
import { Router } from 'express'
import { EventEmitter } from 'node:events'
import { promisify } from 'node:util'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { Worker } from 'node:worker_threads'
import { mkdir, mkdtemp, rename, rm, stat } from 'node:fs/promises'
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
  let active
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
  async function analyze(job) {
    let dir, worker, timer, outcome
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
        old?.version === version && (await stat(folder(old)).catch(() => false))
          ? old.revision
          : null
      const result = await new Promise((resolve, reject) => {
        worker = new Worker(new URL('./repository/worker.js', import.meta.url), {
          workerData: { url: job.url, dir, previous },
          resourceLimits: { maxOldGenerationSizeMb: 512 },
        })
        job.stop = () => {
          worker.postMessage('stop')
          reject(problem(409, 'Analysis cancelled'))
        }
        timer = setTimeout(() => {
          worker.postMessage('stop')
          reject(problem(408, 'Analysis time limit reached'))
        }, limits.ms)
        if (job.cancelled) job.stop()
        worker.on('message', (m) => {
          if (m.stage) send(m.stage)
          else if (m.error) reject(problem(422, m.error))
          else resolve(m.result)
        })
        worker.on('error', reject)
        worker.on('exit', () => reject(problem(500, 'Analysis worker stopped')))
      })
      clearTimeout(timer)
      delete job.stop
      send('Saving results')
      if (!result.cached) {
        const row = { id: job.id, url: job.url, version, ...result }
        await mkdir(join(root, row.id), { recursive: true })
        if (!(await stat(folder(row)).catch(() => false))) {
          await rename(dir, folder(row))
          dir = null
        }
        await store.save(row)
        if (old && old.revision !== row.revision)
          await rm(folder(old), { force: true, recursive: true })
      }
      outcome = [result.cached ? 'Revision already analyzed' : 'Analysis completed', 'ready']
    } catch (e) {
      outcome = [
        e.publicMessage || 'Could not save analysis. Check storage.',
        job.cancelled ? 'cancelled' : 'failed',
      ]
    } finally {
      clearTimeout(timer)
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
      .parse(req.query.page || 1)
    const rows = await store.list()
    res.json({ items: rows.slice((page - 1) * 20, page * 20), total: rows.length })
  })
  router.post('/', (req, res) => {
    const url = z.object({ url: z.union([z.literal('demo'), urlSchema]) }).parse(req.body).url
    if (active) throw problem(409, 'Analysis already running')
    const id = createHash('sha256').update(url).digest('hex').slice(0, 24)
    const job = { id, url, stage: 'Validating repository', state: 'running' }
    active = job
    jobs.delete(id)
    jobs.set(id, job)
    if (jobs.size > 100) jobs.delete(jobs.keys().next().value)
    void analyze(job)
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
    if (active) throw problem(409, 'Wait for analysis to finish')
    if (req.body?.confirm !== row.url) throw problem(400, 'Confirm repository URL')
    folder(row)
    await store.remove(row.id)
    jobs.delete(row.id)
    await rm(join(root, row.id), { recursive: true, force: true })
    res.sendStatus(204)
  })
  router.get('/:id', (_req, res) => res.json(res.locals.row))
  router.get('/:id/source', async (req, res) =>
    res.json({ text: await source(res.locals.row, req.query.path) }),
  )
  router.post('/:id/simulate', (req, res) => res.json(simulate(res.locals.row.analysis, req.body)))
  const snapshots = snapshotService(db, folder)
  router.get('/:id/history', (_req, res) => res.json(res.locals.row.analysis.history))
  router.get('/:id/commits/:hash', async (req, res) =>
    res.json(await snapshots(res.locals.row, req.params.hash)),
  )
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
  return { api, cancel }
}
