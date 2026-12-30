import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Worker } from 'node:worker_threads'
import { urlSchema } from '../server/src/repository/git.js'
const url = urlSchema.parse(process.argv[2] || 'https://github.com/dhiraj2027/RepoDNA')
const dir = await mkdtemp(join(tmpdir(), 'dna-live-'))
try {
  const worker = new Worker(new URL('../server/src/repository/worker.js', import.meta.url), {
    workerData: { dir, url },
  })
  for await (const message of (await import('node:events')).on(worker, 'message', {
    signal: AbortSignal.timeout(120000),
  })) {
    const { stage, error, result } = message[0]
    if (error) throw Error(error)
    if (stage) console.log(stage)
    if (result) {
      const { files, graph, history, warnings } = result.analysis
      console.log({
        branch: result.branch,
        revision: result.revision,
        files: files.length,
        edges: graph.edges.length,
        commits: history.commits.length,
        warnings: warnings.length,
      })
      break
    }
  }
} finally {
  await rm(dir, { force: true, recursive: true, maxRetries: 5 })
}
