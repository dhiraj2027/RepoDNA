import { parentPort, workerData } from 'node:worker_threads'
import { scan } from './git.js'
import { analyze } from '../parser/analyze.js'
const { dir, revision, files } = workerData
try {
  const cache = new Map()
  for (const f of files)
    if (f.imports) {
      // Reuse lexical facts only. Resolution can change when sibling paths change.
      for (const i of f.imports) {
        delete i.target
        delete i.category
      }
      for (const e of f.exports) if (e.index !== undefined) delete e.id
      for (const c of [...f.calls, ...(f.references || [])]) if (c.index !== undefined) delete c.to
      cache.set(f.path + ':' + f.oid, f)
    }
  parentPort.postMessage({
    graph: analyze(scan(dir, revision, undefined, { historical: true }), undefined, cache).graph,
  })
} catch (e) {
  parentPort.postMessage({ error: e.safe || 'Cannot read historical source.' })
}
