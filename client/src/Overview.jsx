import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import { link, title } from './api'
import { ArrowUpRight } from 'lucide-react'
const Graph = lazy(() => import('./Graph'))
export default function Overview({ repo, files, symbols, graph, history, health, churn }) {
  const languages = Object.entries(Object.groupBy(files, (f) => f.path.split('.').pop())).sort(
    (a, b) => b[1].length - a[1].length,
  )
  return (
    <>
      <h1>{title(repo.url)}</h1>
      <p>{repo.description}</p>
      <div className="metrics">
        {Object.entries({
          Files: files.length,
          Functions: symbols.filter((s) => s.type !== 'class').length,
          Components: symbols.filter((s) => s.type === 'component').length,
          Dependencies: graph.edges.length,
          Cycles: graph.cycles.length,
        }).map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <div className="split">
        <section className="panel">
          <Link className="row" to={link(repo.id, 'graph')}>
            Architecture <ArrowUpRight />
          </Link>
          <Suspense fallback="Loading graph…">
            <Graph graph={graph} preview />
          </Suspense>
        </section>
        <section className="panel pad">
          <h2>File distribution</h2>
          {languages.map(([ext, list]) => (
            <div key={ext} className="mb-4">
              <div className="flex justify-between">
                <span>.{ext}</span>
                {list.length}
              </div>
              <progress aria-label={ext + ' files'} value={list.length} max={files.length} />
            </div>
          ))}
        </section>
      </div>
      <section className="panel pad">
        <Link to={link(repo.id, 'health')}>
          <h2>Code health · {health.length} findings ↗</h2>
        </Link>
        <h3>Most changed paths</h3>
        {churn.slice(0, 4).map(([path, count]) => (
          <p key={path}>
            {path} · {count} {count === 1 ? 'commit' : 'commits'}
          </p>
        ))}
        <h2 className="mt-5">Recent commits</h2>
        {history.commits.slice(0, 4).map((c) => (
          <Link className="row" key={c.hash} to={link(repo.id, 'history', c.hash)}>
            <code>{c.hash.slice(0, 7)}</code>
            {c.message}
            <small className="ml-auto">{c.author}</small>
          </Link>
        ))}
      </section>
    </>
  )
}
